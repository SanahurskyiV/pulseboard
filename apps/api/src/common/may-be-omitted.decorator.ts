import { ValidateIf } from 'class-validator';

/** Like @IsOptional(), but null is still an error. @IsOptional() would let null through. */
export const MayBeOmitted = () => ValidateIf((_, value) => value !== undefined);
