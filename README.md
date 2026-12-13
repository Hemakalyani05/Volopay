# QuoteFlow — Smart Quotation & Client Management

A full-stack quotation management MVP built for the Volopay Product & Tech assignment. Claude performs the language understanding and writing; QuoteFlow provides persistent business operations. There are no AI provider keys or AI model calls in this application.

## Features

- Email/password registration and login with bcrypt + JWT
- Multi-user data isolation for clients and quotations
- Client directory (create, edit, search)
- Quotation creation/editing with line items, discounts, tax and validation
- Quotation status workflow: draft, sent, accepted, rejected, expired
- Public, tokenized quotation preview with accept/reject response
- Downloadable PDF quotation
- Dashboard analytics and quotation pipeline
- Payment recording API with balance validation
- Remote MCP endpoint using Streamable HTTP
- MCP tools: `list_clients`, `create_client`, `create_quotation`, `list_quotations`, `update_quotation_status`

## Requirements

- Node.js 20 or newer recommended
- MySQL 8+
- A Claude client that supports remote MCP servers

## 1. Database setup

Create the database and tables:

```bash
mysql -u root -p < database/schema.sql
```

## 2. Configure the backend

```bash
cd server
cp .env.example .env
```

Edit `server/.env` with your MySQL credentials and a long random `JWT_SECRET`.

## 3. Install and run

From the project root:

```bash
npm install
npm install --prefix server
npm install --prefix client
npm run dev
```

Frontend: http://localhost:5173  
Backend health: http://localhost:4000/api/health  
MCP endpoint: http://localhost:4000/mcp

You can also run each app separately with `npm run dev --prefix server` and `npm run dev --prefix client`.

## 4. Configure the frontend for deployment

Create `client/.env` or configure environment variables in your frontend host:

```env
VITE_API_URL=https://YOUR-BACKEND-DOMAIN/api
VITE_SERVER_URL=https://YOUR-BACKEND-DOMAIN
```

Set backend environment variables:

```env
PORT=4000
NODE_ENV=production
CLIENT_URL=https://YOUR-FRONTEND-DOMAIN
PUBLIC_APP_URL=https://YOUR-FRONTEND-DOMAIN
JWT_SECRET=use-a-long-random-secret
DB_HOST=YOUR-MYSQL-HOST
DB_PORT=3306
DB_USER=YOUR-MYSQL-USER
DB_PASSWORD=YOUR-MYSQL-PASSWORD
DB_NAME=quoteflow
```

Deploy `client` as a Vite static site and `server` as a Node web service. Provision a managed MySQL database and import `database/schema.sql` before testing. Configure the frontend rewrite so `/public/*` routes return `index.html` (Vercel's Vite preset normally handles SPA fallback; otherwise add a rewrite).

## 5. Connect Claude to MCP

The MCP endpoint is `/mcp` and uses Streamable HTTP. It authenticates each request using the QuoteFlow JWT as a bearer token.

1. Register and sign in to QuoteFlow.
2. Copy your access token from Settings → Claude + MCP connection.
3. Use your deployed endpoint URL, for example `https://YOUR-BACKEND-DOMAIN/mcp`.
4. Configure the remote MCP client with the endpoint and `Authorization: Bearer YOUR_QUOTEFLOW_TOKEN` header. The exact connection UI depends on your Claude plan/client and current MCP support.
5. Try: “List my clients”, then “Create a quotation for [client] with these line items…”.

Never paste the token into public code, screenshots, GitHub, or a shared document. JWTs expire after seven days; sign in again and replace the token when needed.

## Demo flow for evaluators

1. Register a fresh workspace and add a client.
2. Connect Claude to the deployed `/mcp` endpoint with the workspace token.
3. Ask Claude to create a quotation for the client.
4. Refresh QuoteFlow and show the new quotation in the dashboard.
5. Open and edit the quotation, then download its PDF.
6. Open its public share URL and accept/reject it.

## Important production hardening before real customers

This is a strong assignment MVP, not a fully audited financial product. Before commercial use, add rate limiting, email verification and password reset, refresh-token/session revocation, audit logs, stricter public-link controls, CSRF strategy if cookie auth is introduced, backups, monitoring, and automated tests. The payment screen is a tracking foundation; no payment gateway is connected.
