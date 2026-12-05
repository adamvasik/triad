import { SetMetadata } from '@nestjs/common';

export const ALLOW_SUSPENDED_ORG_KEY = 'allowSuspendedOrg';

export const AllowSuspendedOrg = () => SetMetadata(ALLOW_SUSPENDED_ORG_KEY, true);
