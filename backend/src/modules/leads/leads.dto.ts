import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { LeadStatus, Priority, Prisma, Source } from "@prisma/client";
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";
import { PageQuery, Trim, WhenDefined } from "../../validation";

export class CreateLead {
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

  @ApiPropertyOptional({ enum: Source })
  @WhenDefined()
  @IsEnum(Source)
  source?: Source;

  @ApiPropertyOptional({ enum: LeadStatus })
  @WhenDefined()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @ApiPropertyOptional({ enum: Priority })
  @WhenDefined()
  @IsEnum(Priority)
  priority?: Priority;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @ApiPropertyOptional({ format: "uuid" })
  @WhenDefined()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  companyId?: string | null;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  contactId?: string | null;
}

export class UpdateLead extends PartialType(CreateLead, {
  skipNullProperties: false,
}) {}

const sortFields = ["createdAt", "name", "status", "priority"] as const;
export class LeadQuery extends PageQuery {
  @ApiPropertyOptional({ enum: LeadStatus })
  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @ApiPropertyOptional({ enum: Source })
  @IsOptional()
  @IsEnum(Source)
  source?: Source;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ enum: sortFields })
  @IsOptional()
  @IsIn(sortFields)
  sort: (typeof sortFields)[number] = "createdAt";

  @ApiPropertyOptional({ enum: ["asc", "desc"] })
  @IsOptional()
  @IsIn(["asc", "desc"])
  direction: Prisma.SortOrder = "desc";
}
