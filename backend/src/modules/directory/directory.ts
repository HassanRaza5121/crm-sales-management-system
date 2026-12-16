import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
} from "@nestjs/swagger";
import { Company, Contact, Prisma, Role } from "@prisma/client";
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";
import { Account, CurrentUser, Roles } from "../auth/auth";
import { Database } from "../../database";
import {
  Page,
  PageQuery,
  pageResult,
  pageValues,
  Trim,
} from "../../validation";

class CompanyInput {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ["https", "http"], require_protocol: true })
  @MaxLength(500)
  website?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  industry?: string | null;
}

class CompanyUpdate extends PartialType(CompanyInput, {
  skipNullProperties: false,
}) {}

class ContactInput {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  companyId?: string | null;
}

class ContactUpdate extends PartialType(ContactInput, {
  skipNullProperties: false,
}) {}

function relatedSalesRecords(user: Account): {
  archivedAt: null;
  ownerId?: string;
} {
  return {
    archivedAt: null,
    ownerId: user.role === Role.REP ? user.id : undefined,
  };
}

export function contactScope(user: Account): Prisma.ContactWhereInput {
  const related = relatedSalesRecords(user);
  return {
    archivedAt: null,
    OR:
      user.role === Role.REP
        ? [{ leads: { some: related } }, { deals: { some: related } }]
        : undefined,
  };
}

export function companyScope(user: Account): Prisma.CompanyWhereInput {
  const related = relatedSalesRecords(user);
  return {
    archivedAt: null,
    OR:
      user.role === Role.REP
        ? [
            { leads: { some: related } },
            { deals: { some: related } },
            { contacts: { some: contactScope(user) } },
          ]
        : undefined,
  };
}

type DirectoryLinks = { companyId?: string | null; contactId?: string | null };

export async function validateDirectoryLinks(
  db: Pick<Database, "company" | "contact">,
  user: Account,
  links: DirectoryLinks,
  previous?: DirectoryLinks,
): Promise<void> {
  const companyChanged =
    links.companyId !== undefined && links.companyId !== previous?.companyId;
  const contactChanged =
    links.contactId !== undefined && links.contactId !== previous?.contactId;
  if (!companyChanged && !contactChanged) return;

  if (
    companyChanged &&
    links.companyId &&
    !(await db.company.findFirst({
      where: { ...companyScope(user), id: links.companyId },
      select: { id: true },
    }))
  ) {
    throw new BadRequestException("Company is unavailable");
  }

  const companyId =
    links.companyId === undefined ? previous?.companyId : links.companyId;
  const contactId =
    links.contactId === undefined ? previous?.contactId : links.contactId;
  if (!contactId || (!contactChanged && !companyId)) return;

  const contact = contactChanged
    ? await db.contact.findFirst({
        where: { ...contactScope(user), id: contactId },
        select: { companyId: true },
      })
    : await db.contact.findUnique({
        where: { id: contactId },
        select: { companyId: true },
      });
  if (!contact) throw new BadRequestException("Contact is unavailable");
  if (companyId && contact.companyId !== companyId)
    throw new BadRequestException(
      "Contact must belong to the selected company",
    );
}

const recordPreview = { id: true, name: true } as const;
const dealPreview = { id: true, title: true, stage: true } as const;

@Injectable()
class DirectoryService {
  constructor(private readonly database: Database) {}

  async companies(user: Account, query: PageQuery): Promise<Page<Company>> {
    const where: Prisma.CompanyWhereInput = {
      ...companyScope(user),
      name: query.search
        ? { contains: query.search, mode: "insensitive" }
        : undefined,
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.company.findMany({
          where,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.company.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async company(
    user: Account,
    id: string,
  ): Promise<
    Company & {
      contacts: { id: string; name: string }[];
      leads: { id: string; name: string }[];
      deals: Prisma.DealGetPayload<{ select: typeof dealPreview }>[];
    }
  > {
    const related = relatedSalesRecords(user);
    const company = await this.database.company.findFirst({
      where: { ...companyScope(user), id },
      include: {
        contacts: {
          where: contactScope(user),
          select: recordPreview,
          take: 50,
          orderBy: { name: "asc" },
        },
        leads: {
          where: related,
          select: recordPreview,
          take: 50,
          orderBy: { name: "asc" },
        },
        deals: {
          where: related,
          select: dealPreview,
          take: 50,
          orderBy: { title: "asc" },
        },
      },
    });
    if (!company) throw new NotFoundException("Company not found");
    return company;
  }

  createCompany(input: CompanyInput): Promise<Company> {
    return this.database.company.create({ data: input });
  }

  updateCompany(
    user: Account,
    id: string,
    input: CompanyUpdate,
  ): Promise<Company> {
    return this.database.company.update({
      where: { ...companyScope(user), id },
      data: input,
    });
  }

  async archiveCompany(id: string): Promise<void> {
    await this.database.company.update({
      where: { id, archivedAt: null },
      data: { archivedAt: new Date() },
    });
  }

  async contacts(user: Account, query: PageQuery): Promise<Page<Contact>> {
    const where: Prisma.ContactWhereInput = {
      ...contactScope(user),
      AND: query.search
        ? [
            {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
              ],
            },
          ]
        : undefined,
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.contact.findMany({
          where,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.contact.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async contact(
    user: Account,
    id: string,
  ): Promise<
    Contact & {
      company: { id: string; name: string } | null;
      leads: { id: string; name: string }[];
      deals: Prisma.DealGetPayload<{ select: typeof dealPreview }>[];
    }
  > {
    const related = relatedSalesRecords(user);
    const contact = await this.database.contact.findFirst({
      where: { ...contactScope(user), id },
      include: {
        company: { select: { ...recordPreview, archivedAt: true } },
        leads: {
          where: related,
          select: recordPreview,
          take: 50,
          orderBy: { name: "asc" },
        },
        deals: {
          where: related,
          select: dealPreview,
          take: 50,
          orderBy: { title: "asc" },
        },
      },
    });
    if (!contact) throw new NotFoundException("Contact not found");
    return {
      ...contact,
      company:
        contact.company?.archivedAt === null
          ? { id: contact.company.id, name: contact.company.name }
          : null,
    };
  }

  async createContact(user: Account, input: ContactInput): Promise<Contact> {
    await validateDirectoryLinks(this.database, user, input);
    return this.database.contact.create({
      data: { ...input, email: input.email?.toLowerCase() ?? input.email },
    });
  }

  async updateContact(
    user: Account,
    id: string,
    input: ContactUpdate,
  ): Promise<Contact> {
    await validateDirectoryLinks(this.database, user, input);
    return this.database.contact.update({
      where: { ...contactScope(user), id },
      data: { ...input, email: input.email?.toLowerCase() ?? input.email },
    });
  }

  async archiveContact(id: string): Promise<void> {
    await this.database.contact.update({
      where: { id, archivedAt: null },
      data: { archivedAt: new Date() },
    });
  }
}

@ApiTags("companies")
@ApiBearerAuth()
@Controller("companies")
class CompaniesController {
  constructor(private readonly directory: DirectoryService) {}

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: PageQuery,
  ): Promise<Page<Company>> {
    return this.directory.companies(user, query);
  }

  @Get(":id")
  get(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): ReturnType<DirectoryService["company"]> {
    return this.directory.company(user, id);
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() input: CompanyInput): Promise<Company> {
    return this.directory.createCompany(input);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: CompanyUpdate,
  ): Promise<Company> {
    return this.directory.updateCompany(user, id, input);
  }

  @Roles(Role.ADMIN)
  @Delete(":id")
  @HttpCode(204)
  archive(@Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.directory.archiveCompany(id);
  }
}

@ApiTags("contacts")
@ApiBearerAuth()
@Controller("contacts")
class ContactsController {
  constructor(private readonly directory: DirectoryService) {}

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: PageQuery,
  ): Promise<Page<Contact>> {
    return this.directory.contacts(user, query);
  }

  @Get(":id")
  get(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): ReturnType<DirectoryService["contact"]> {
    return this.directory.contact(user, id);
  }

  @Roles(Role.ADMIN)
  @Post()
  create(
    @CurrentUser() user: Account,
    @Body() input: ContactInput,
  ): Promise<Contact> {
    return this.directory.createContact(user, input);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ContactUpdate,
  ): Promise<Contact> {
    return this.directory.updateContact(user, id, input);
  }

  @Roles(Role.ADMIN)
  @Delete(":id")
  @HttpCode(204)
  archive(@Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.directory.archiveContact(id);
  }
}

@Module({
  controllers: [CompaniesController, ContactsController],
  providers: [DirectoryService],
})
export class DirectoryModule {}
