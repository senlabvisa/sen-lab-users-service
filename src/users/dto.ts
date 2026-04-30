import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const ROLES = ['student', 'teacher', 'admin', 'sysadmin'] as const;

export class CreateUserInput {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(200)
  password!: string;

  @IsString()
  @IsIn(ROLES as unknown as string[])
  role!: (typeof ROLES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneNumber?: string;

  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  gradeLevel?: string;
}

export class ResetPasswordInput {
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(200)
  newPassword?: string;
}

export class ListUsersQuery {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsString()
  @IsIn(ROLES as unknown as string[])
  role?: (typeof ROLES)[number];
}

export class BulkImportRow {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName!: string;

  @IsString()
  @IsIn(ROLES as unknown as string[])
  role!: (typeof ROLES)[number];

  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(200)
  password?: string;

  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  gradeLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneNumber?: string;
}

export class BulkImportInput {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BulkImportRow)
  rows!: BulkImportRow[];
}
