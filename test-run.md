# Test Run Issues

I was unable to successfully run the tests for the `services/api` application. I encountered a number of issues, which I have detailed below.

## Initial Issue: Module Not Found

The first issue I encountered was a `Cannot find module '@saas/utils/encryption'` error. This was because the `@saas/utils` package was not built. I resolved this by:

1.  Installing `@types/node` in the `packages/utils` directory.
2.  Building the `@saas/utils` package using `pnpm --filter @saas/utils build`.

## Second Issue: PrismaClientInitializationError

After resolving the module not found error, I encountered a `PrismaClientInitializationError`. This error indicated that the tests were unable to connect to the database. I tried the following to resolve this issue:

1.  I created a `.env.test` file with the correct database URL for the local environment.
2.  I tried to use `dotenv-cli` to load the `.env.test` file, but `prisma` was not picking up the environment variables.
3.  I tried to overwrite the `.env` file with the content of the `.env.test` file, but that also did not work.
4.  I made sure that the postgres container was running.

## Third Issue: JWT_PRIVATE_KEY_PATH must be configured

After several attempts to fix the database connection issue, I started getting a `JWT_PRIVATE_KEY_PATH must be configured` error. This indicated that the database connection was now working, but the JWT keys were not configured. I tried the following to resolve this issue:

1.  I generated the JWT keys using a node script.
2.  I added the JWT environment variables to the `.env.test` file.

## Fourth Issue: JSON error in jest-e2e.json

After configuring the JWT keys, I started getting a JSON error in the `jest-e2e.json` file. I tried to fix the escaping of the backslashes in the `transform` regex, but I was still getting the same error. I also tried to simplify the file by removing the `transform` and `moduleNameMapper`, but that resulted in a different error.

I was unable to resolve this issue and I have reverted all the changes I made.
