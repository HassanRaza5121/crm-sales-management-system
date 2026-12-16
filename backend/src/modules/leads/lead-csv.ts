import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Injectable,
  Module,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from "@nestjs/swagger";
import { LeadStatus, Prisma } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  validateSync,
} from "class-validator";
import { CsvError, parse } from "csv-parse/sync";
import { Database } from "../../database";
import { Account, CurrentUser } from "../auth/auth";
import { CreateLead, LeadQuery } from "./leads.dto";
import { leadFilter } from "./leads.repository";
import { qualificationTask } from "./qualification";

const fields = [
  "name",
  "email",
  "phone",
  "source",
  "status",
  "priority",
  "notes",
] as const;
const allowed = new Set<string>(fields);
const importLimit = 200;
const importBytes = 45_000;
const exportLimit = 5_000;

class ImportInput {
  @ApiProperty({ maxLength: importBytes })
  @IsString()
  @MaxLength(importBytes)
  csv!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  preview?: boolean;
}

interface ImportIssue {
  record: number;
  message: string;
}
interface ImportRow {
  record: number;
  lead: CreateLead;
}
interface ImportResult {
  valid: number;
  created: number;
  errors: ImportIssue[];
}

export function validateLeadCsv(csv: string): {
  rows: ImportRow[];
  errors: ImportIssue[];
} {
  if (Buffer.byteLength(csv) > importBytes)
    throw new BadRequestException("CSV exceeds 45 KB");
  let records: string[][];
  try {
    records = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      max_record_size: 12_000,
    }) as string[][];
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    return {
      rows: [],
      errors: [
        {
          record: typeof error.records === "number" ? error.records + 1 : 1,
          message: "Invalid CSV quoting, record size, or column count",
        },
      ],
    };
  }
  if (records.length > importLimit + 1)
    throw new BadRequestException("Use at most 200 lead records per import");
  const [header, ...data] = records;
  const headings = header?.map((value) => value.trim().toLowerCase()) ?? [];
  if (
    !headings.includes("name") ||
    new Set(headings).size !== headings.length ||
    headings.some((column) => !allowed.has(column))
  ) {
    return {
      rows: [],
      errors: [
        {
          record: 1,
          message:
            "Include a name column and use only the unique columns from the CSV template",
        },
      ],
    };
  }
  if (!data.length)
    return {
      rows: [],
      errors: [{ record: 2, message: "Add at least one lead record" }],
    };
  const rows: ImportRow[] = [];
  const errors: ImportIssue[] = [];
  const emails = new Set<string>();
  for (const [index, cells] of data.entries()) {
    const record = index + 2;
    const payload = Object.fromEntries(
      headings.flatMap((column, cell) => {
        const value = cells[cell].trim();
        if (!value && column !== "name") return [];
        return [
          [
            column,
            ["source", "status", "priority"].includes(column)
              ? value.toUpperCase()
              : value,
          ],
        ];
      }),
    );
    const lead = plainToInstance(CreateLead, payload);
    if (lead.email) lead.email = lead.email.toLowerCase();
    const issues = validateSync(lead, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (issues.length) {
      errors.push(
        ...issues.flatMap((issue) =>
          Object.values(issue.constraints ?? {}).map((message) => ({
            record,
            message,
          })),
        ),
      );
    } else if (lead.email && emails.has(lead.email)) {
      errors.push({ record, message: "This email is repeated in the file" });
    } else {
      if (lead.email) emails.add(lead.email);
      rows.push({ record, lead });
    }
  }
  return { rows, errors };
}

function csvCell(value: string): string {
  const safe =
    /^[\t\r\n]/.test(value) || /^[=+\-@]/.test(value.trimStart())
      ? "'" + value
      : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

@Injectable()
class LeadCsvService {
  constructor(private readonly db: Database) {}

  async import(user: Account, input: ImportInput): Promise<ImportResult> {
    const parsed = validateLeadCsv(input.csv);
    if (!parsed.rows.length)
      return { valid: 0, created: 0, errors: parsed.errors };
    try {
      return await this.db.$transaction(
        async (tx) => {
          const emails = parsed.rows.flatMap(({ lead }) =>
            lead.email ? [lead.email] : [],
          );
          const existing = await tx.lead.findMany({
            where: {
              archivedAt: null,
              ownerId: user.id,
              email: { in: emails, mode: "insensitive" },
            },
            select: { email: true },
          });
          const existingEmails = new Set(
            existing.map(({ email }) => email?.toLowerCase()),
          );
          const duplicates = parsed.rows.filter(
            ({ lead }) => lead.email && existingEmails.has(lead.email),
          );
          const errors = [
            ...parsed.errors,
            ...duplicates.map(({ record }) => ({
              record,
              message: "An active lead assigned to you already has this email",
            })),
          ].sort((a, b) => a.record - b.record);
          const valid = parsed.rows.length - duplicates.length;
          if (errors.length || input.preview !== false)
            return { valid, created: 0, errors };
          const inserted = await tx.lead.createManyAndReturn({
            data: parsed.rows.map(({ lead }) => ({
              ...lead,
              ownerId: user.id,
            })),
          });
          const tasks = inserted
            .filter((lead) => lead.status === LeadStatus.QUALIFIED)
            .map(qualificationTask);
          if (tasks.length)
            await tx.task.createMany({ data: tasks, skipDuplicates: true });
          return { valid, created: inserted.length, errors: [] };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      ) {
        throw new ConflictException(
          "Leads changed during import. Validate the file again.",
        );
      }
      throw error;
    }
  }

  async export(user: Account, query: LeadQuery): Promise<string> {
    const leads = await this.db.lead.findMany({
      where: leadFilter(user, query),
      select: {
        name: true,
        email: true,
        phone: true,
        source: true,
        status: true,
        priority: true,
        notes: true,
      },
      orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
      take: exportLimit + 1,
    });
    if (leads.length > exportLimit)
      throw new BadRequestException(
        "Narrow the filters to export at most 5,000 leads",
      );
    return (
      [
        fields.join(","),
        ...leads.map((lead) =>
          fields.map((field) => csvCell(lead[field] ?? "")).join(","),
        ),
      ].join("\r\n") + "\r\n"
    );
  }
}

@ApiTags("lead CSV")
@ApiBearerAuth()
@Controller("lead-csv")
class LeadCsvController {
  constructor(private readonly service: LeadCsvService) {}

  @Get()
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="relay-leads.csv"')
  export(
    @CurrentUser() user: Account,
    @Query() query: LeadQuery,
  ): Promise<string> {
    return this.service.export(user, query);
  }

  @Post()
  @HttpCode(200)
  import(
    @CurrentUser() user: Account,
    @Body() input: ImportInput,
  ): Promise<ImportResult> {
    return this.service.import(user, input);
  }
}

@Module({ controllers: [LeadCsvController], providers: [LeadCsvService] })
export class LeadCsvModule {}
