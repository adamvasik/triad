# Auth Module

This module implements a complete, secure, and production-ready authentication and authorization service for a multi-tenant SaaS platform.

## Features

- **Secure Sign-up and Login:** Password hashing with Argon2.
- **Email Verification & Password Reset:** Token-based flows for account security.
- **Token-Based Authentication:**
  - **Access Tokens:** Short-lived JWTs (RS256) for accessing protected resources.
  - **Refresh Tokens:** Long-lived, secure, HTTP-only cookie-based refresh tokens with automatic rotation and reuse detection to prevent token theft.
- **CSRF Protection:** Double-submit cookie pattern protects cookie-based endpoints (`/auth/refresh`).
- **Multi-Factor Authentication (MFA):** Time-based One-Time Passwords (TOTP) for enhanced security.
- **API Keys:** Securely generate and manage API keys for programmatic access.
- **Session Management:** Users can view and revoke their active sessions.
- **Admin Capabilities:** Admins can manage and revoke sessions for any user.
- **Security Hardening:** Global and endpoint-specific rate limiting to prevent brute-force attacks.

---

## Setup

### 1. Environment Variables

Create a `.env` file in the `services/api` directory and add the following variables:

```bash
# Database Connection
DATABASE_URL="postgresql://user:password@localhost:5432/mydatabase?schema=public"

# --- Core Security Secrets ---
# Used for HMAC-hashing refresh tokens. MUST be a long, random string.
# Generate with: openssl rand -hex 32
TOKEN_HASH_SECRET=your_super_secret_for_hashing_tokens

# Used for encrypting sensitive data at rest (e.g., MFA secrets). MUST be a 32-byte, base64-encoded key.
# Generate with: openssl rand -base64 32
ENCRYPTION_KEY=your_32_byte_base64_encoded_encryption_key

# --- JWT (RS256) Configuration ---
# See "Generating JWT Keys" section below for instructions.
JWT_PRIVATE_KEY_PATH=./keys/jwt_private.pem
JWT_PUBLIC_KEY_PATH=./keys/jwt_public.pem
JWT_ALGORITHM=RS256

# --- Token Time-to-Live (TTL) ---
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=14

# --- Password Hashing (Argon2) ---
# These are sensible defaults. Higher values are more secure but slower.
ARGON2_TIME_COST=3
ARGON2_MEMORY_COST=65536 # 64MB

# --- MFA Configuration ---
MFA_APP_NAME="MySaaSPlatform" # The name displayed in the user's authenticator app

# --- Node Environment ---
NODE_ENV=development # 'production' for deployed environments
```

### 2. Generating JWT Keys (RS256)

This service uses RS256 for signing JWTs, which requires a private/public key pair.

1.  **Create a directory for your keys:**
    ```bash
    mkdir -p services/api/keys
    ```

2.  **Generate the private key:**
    ```bash
    openssl genpkey -algorithm RSA -out services/api/keys/jwt_private.pem -pkeyopt rsa_keygen_bits:2048
    ```

3.  **Extract the public key from the private key:**
    ```bash
    openssl rsa -in services/api/keys/jwt_private.pem -pubout -out services/api/keys/jwt_public.pem
    ```
    **IMPORTANT:** Never commit your private key. Add `services/api/keys/` to your `.gitignore` file.

### 3. Database Migrations

Run the following command to apply the necessary database schema changes:

```bash
# This command requires an interactive environment.
# In a non-interactive environment (like the one this agent uses),
# this step must be handled manually by the user.
pnpm --filter triad-backend exec prisma migrate dev
```

---

## Running the Service

### Start the Development Server
```bash
pnpm --filter triad-backend run start:dev
```

### Run Automated Tests
```bash
pnpm --filter triad-backend run test:e2e
```

---

## Example API Flows (using cURL)

These examples assume the server is running on `http://localhost:4000`.

### 1. Standard User Flow (Signup -> Verify -> Login -> Refresh -> Logout)

**Step 1: Sign up a new user**
```bash
curl -X POST http://localhost:4000/auth/signup \
-H "Content-Type: application/json" \
-d '{
  "email": "test@example.com",
  "password": "strongpassword123",
  "firstName": "Test"
}'
```
> **Note:** In a real application, the verification token would be sent via email. For testing, you would need to retrieve it from the database.

**Step 2: Verify the user's email**
(Assuming you have retrieved the raw verification token)
```bash
curl -X GET http://localhost:4000/auth/verify?token=<your-verification-token>
```

**Step 3: Log in**
This request will return an `accessToken` in the body and set `refreshToken` and `csrfToken` as cookies.
```bash
# Use -c cookies.txt to save cookies, and -b cookies.txt to send them.
curl -X POST http://localhost:4000/auth/login \
-H "Content-Type: application/json" \
-c cookies.txt \
-d '{
  "email": "test@example.com",
  "password": "strongpassword123"
}'
```

**Step 4: Access a protected route with the Access Token**
```bash
ACCESS_TOKEN=$( # Extract from the login response )
curl -X GET http://localhost:4000/auth/sessions \
-H "Authorization: Bearer $ACCESS_TOKEN"
```

**Step 5: Refresh tokens**
The client must read the `csrfToken` cookie and send its value in the `X-CSRF-Token` header.
```bash
# Extract the CSRF token from the cookie file (this is a simplified example)
CSRF_TOKEN=$(grep 'csrfToken' cookies.txt | cut -f7)

curl -X POST http://localhost:4000/auth/refresh \
-H "X-CSRF-Token: $CSRF_TOKEN" \
-b cookies.txt -c cookies.txt # Use existing cookies and save new ones
```
This returns a new `accessToken` and sets new `refreshToken` and `csrfToken` cookies.

**Step 6: Log out**
This invalidates the refresh token and clears the cookies.
```bash
curl -X POST http://localhost:4000/auth/logout \
-H "Authorization: Bearer $ACCESS_TOKEN" \
-b cookies.txt
```

### 2. MFA Flow

**Step 1: Setup MFA (Authenticated Route)**
```bash
curl -X POST http://localhost:4000/auth/mfa/setup \
-H "Authorization: Bearer $ACCESS_TOKEN"
```
> This returns a `qrCodeDataUrl`. Scan this with an authenticator app (e.g., Google Authenticator).

**Step 2: Confirm MFA with the code from your app**
```bash
# Get the 6-digit code from your authenticator app
MFA_CODE="123456"

curl -X POST http://localhost:4000/auth/mfa/confirm \
-H "Authorization: Bearer $ACCESS_TOKEN" \
-H "Content-Type: application/json" \
-d '{ "code": "'$MFA_CODE'" }'
```

**Step 3: Log in (MFA is now required)**
The first login request will now return `mfaRequired: true`.
```bash
curl -X POST http://localhost:4000/auth/login \
-H "Content-Type: application/json" \
-d '{ "email": "test@example.com", "password": "strongpassword123" }'
```
> This returns a `tempSessionId`.

**Step 4: Verify MFA to complete login**
```bash
TEMP_SESSION_ID=$( # Extract from previous response )
MFA_CODE=$( # Get new code from your app )

curl -X POST http://localhost:4000/auth/mfa/verify \
-H "Content-Type: application/json" \
-c cookies.txt \
-d '{ "tempSessionId": "'$TEMP_SESSION_ID'", "code": "'$MFA_CODE'" }'
```
> This completes the login, returning an `accessToken` and setting the necessary cookies.