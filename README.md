# Minimal Multi-Tenant TypeScript API Template

[![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/iamezga/api--ts-base)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

---

A minimal boilerplate for building scalable and maintainable multi-tenant Node.js APIs using TypeScript. It is founded on the principles of **Clean Architecture** to ensure a clear separation of concerns, making the codebase testable and easy to evolve.

This is the **base template**: authentication (including password recovery), organizations/tenants, memberships, a static RBAC catalog, audit logging, sagas, background queues and email — with **no business model**. It was taken from a more complex personal project I am working on; I have deliberately excluded business-related aspects that can be added to projects (billing, plans, invitations, public signup, custom roles), so that each project developed on this foundation can define its own.

## ✨ Architectural Highlights

This template is built around a set of modern engineering principles to ensure the codebase remains clean and grows gracefully.

- **Clean Architecture**: Strict separation between business logic (domain), application rules (use cases), and infrastructure (frameworks, databases). This keeps the core logic pure and independent of external details.

- **Dependency Injection**: A centralized, singleton `DependencyContainer` manages the lifecycle of all services, repositories, and libraries, promoting loose coupling and simplifying testing.

- **Role-Based Access Control (RBAC)**: Features a built-in RBAC system. Permissions are defined and assigned to roles. Users are then assigned a role, granting them a specific set of capabilities. The `permissionMiddleware` automatically enforces these rules for protected routes.

- **True Multi-Tenancy Architecture**: The system is built from the ground up as a multi-tenant application with a strict, closed data isolation model.
  - **Data Scoping**: Every tenant-specific resource, such as `Users`, `Tasks` and `Roles`, is mandatorily tied to an `organizationId`, ensuring structural data isolation at the database level.
  - **Secure Repositories**: The data access layer (Repositories) enforces tenancy by automatically filtering queries by `organizationId`. This prevents any possibility of data leakage between tenants. There is no platform/SYSTEM scope: every organization and role is tenant-scoped.

- **Flexible Background Job System**: Features a powerful background job system powered by BullMQ. The worker acts as a generic job router, processing different types of tasks (e.g., `useCase` executions, custom `jobScripts`) based on a `jobType` property in the job payload. This decouples the job dispatching logic from the execution logic, making the system highly extensible.

- **Request Lifecycle via `Job` Object**: Each incoming request is encapsulated in a `Job` context object. This object carries the request's data, metadata, and authenticated user through a chain of middlewares, ensuring that use cases remain pure and focused on business logic.

- **Pluggable Infrastructure**: The `infrastructureManager` orchestrates specialized managers (`databaseManager`, `queueManager`). This separates database concerns from other services like message queues, making it easy to add or swap providers without impacting the core application.

- **Graceful Shutdown**: Correctly handles `SIGTERM` and `SIGINT` signals to close database connections and other resources before exiting, which is essential for reliability in containerized environments.

- **Scalable Workers**: The worker process (`src/worker.ts`) is highly scalable. A single worker process can efficiently listen to multiple queues, which is ideal for managing various low-to-medium traffic tasks. For high-load queues, you can still launch dedicated worker processes, allowing you to scale different types of background tasks independently.

- **Traceable Logging (Pino)**: For enhanced observability, every request `Job` gets a dedicated child logger instance. All logs generated during that request's lifecycle are automatically tagged with a unique request ID, making it simple to trace the complete flow of an operation.

- **Automated Error Reporting (Sentry)**: The global `errorMiddleware` automatically captures unhandled (500-level) exceptions. It enriches error reports with valuable context—like the user ID, request ID, and job payload—before sending them to Sentry, dramatically speeding up debugging in production.

## 🗄️ Data Persistence Strategy

This template employs a polyglot persistence strategy, using different databases for tasks they are best suited for. This avoids the "one size fits all" problem and optimizes for performance and scalability.

- **PostgreSQL (via Prisma)**: The primary database for core business entities.
  - **Usage**: Stores relational data like `Users`, `Roles`, `Permissions`, and `Organizations`.
  - **Why?**: PostgreSQL's ACID compliance and strong consistency guarantees are ideal for critical business data. Prisma provides a powerful, type-safe ORM for interacting with it.

- **Redis**: Used for session management and caching.
  - **Usage**: Stores active user session metadata and serves as the message broker for the **BullMQ** job queue.
  - **Why?**: As an in-memory key-value store, Redis provides the extremely low-latency access required for session validation and the high-speed message passing needed for an efficient background job system.

- **MongoDB**: Dedicated to storing audit logs.
  - **Usage**: The `AuditRepository` writes event logs to a MongoDB collection.
  - **Why?**: MongoDB's flexible, document-based schema is perfect for audit logs, which can vary in structure. Its high write throughput is well-suited for append-only logging operations that shouldn't slow down the main application flow.

## 🏛️ Architecture Deep Dive

The project strictly follows the principles of **Clean Architecture**, separating concerns into distinct layers.

1.  **Presentation Layer (`src/http`)**
    - **Responsibility**: Handles all things HTTP. This is the outermost layer.
    - **Components**: Express server, routes, and the middleware chain. It translates HTTP requests into calls to the application layer.

2.  **Application Layer (`src/modules/*/useCases`)**
    - **Responsibility**: Contains the application-specific business logic. It orchestrates the flow of data between the domain and the infrastructure.
    - **Components**: Use Cases (e.g., `UserCreateUseCase`). A use case knows _how_ to achieve a business goal by coordinating repositories and domain entities.

3.  **Domain Layer (`src/modules/*/entities`)**
    - **Responsibility**: The core of the application. Contains the enterprise-wide business rules and entities.
    - **Components**: Domain entities (e.g., `User`, `Role`), value objects, and repository interfaces. This layer has **zero dependencies** on any other layer.

4.  **Core Layer (`src/core`)**
    - **Responsibility**: Orchestrates the application's main architectural components.
    - **Components**: `DependencyContainer`, `RepositoryManager`, and `UseCaseFactory`. This layer is responsible for wiring everything together.

5.  **Infrastructure Layer (`src/infrastructure`, `src/modules/*/repository`)**
    - **Responsibility**: The "details". Contains all the concrete implementations for external services and data access.
    - **Components**: The `infrastructureManager` orchestrates the `databaseManager` (for DBs) and `queueManager` (for message queues). The concrete `Repository` implementations are located in `src/modules/*/repository`.

## 🚀 Getting Started

The guided setup requires Node.js 22+, npm, PostgreSQL, Redis, and MongoDB.
MongoDB is required by default because `.env.example` enables it in
`DATABASE_PROVIDERS` and sets `AUDIT_PROVIDER=mongo`. To run without MongoDB,
set `DATABASE_PROVIDERS=postgres,redis` and `AUDIT_PROVIDER=postgres` in `.env`
before running setup.

```sh
git clone https://github.com/iamezga/api--ts-base.git my-new-api
cd my-new-api
npm install
npm run setup
```

`npm run setup` creates `.env`, generates Prisma Client, deploys migrations,
seeds tenant data, then starts the API briefly and verifies
`http://localhost:5000/docs`.

Configure real database, JWT, and email values in `.env` before setup.
The seed creates two tenant organizations (`Innovatech Solutions`,
`Quantum Dynamics`) with `admin@<org>.com`, `editor@<org>.com` and
`viewer@<org>.com` users — all with password `@Password12@`.

There is no public signup: users are provisioned via `user.create` (private)
or the seed, and tenants are created via `organization.create` (any active
user can bootstrap their own organization with owner role). Suggested
extensions — as implemented in the original project this template was
extracted from — include: public signup with email verification, member
invitations, custom roles/permissions CRUD, and billing.

Start services after setup:

```sh
npm run dev
npm run worker emails
```

## Docker

`docker-compose.yml` provides the backing services (PostgreSQL, MongoDB,
Redis) plus optional `api` and `worker` profiles. The container image
contains both process entry points: the API runs `node dist/index.js` and
the worker runs `node dist/worker.js emails maintenance`.

### Option A — Docker for services, local processes for the app

Recommended for day-to-day development: databases in containers, API and
worker running locally with hot reload.

```sh
docker compose up -d postgres mongo redis
cp .env.example .env
npm run setup -- --docker
```

`setup -- --docker` fills the empty database URLs in `.env` with the
compose-exposed localhost ports, generates a real `JWT_SECRET`, sets a
local `EXPRESS_CORS_ORIGIN`, then runs migrations, seed and a boot check.
Existing non-empty values are never overwritten.

Compose publishes the databases on non-standard host ports
(`5433`/`27018`/`6380`) to avoid colliding with locally installed
services. To use different host ports, set `POSTGRES_HOST_PORT`,
`MONGO_HOST_PORT` and/or `REDIS_HOST_PORT` **before** `docker compose up`
and `npm run setup` — both read the same variables, so `.env` and the
published ports stay in sync.

Then start the app as usual:

```sh
npm run dev
npm run worker emails
```

### Option B — Fully containerized API and worker

```sh
docker compose up -d postgres mongo redis
cp .env.example .env
npm run setup -- --docker        # same .env preparation as Option A
docker compose run --rm migrate  # prisma migrate deploy (one-shot)
docker compose --profile api --profile worker up -d
```

Compose runs the API and worker with `NODE_ENV=production`, which rejects
the `.env.example` placeholders — `setup -- --docker` already takes care of
`JWT_SECRET` and `EXPRESS_CORS_ORIGIN`. If you skip setup, set both manually
(`openssl rand -hex 32` for the secret).

The API and worker reuse the same runtime image. Scale the worker when
needed; BullMQ distributes queue jobs across replicas:

```sh
docker compose --profile worker up -d --scale worker=3
```

Migrations are deliberately a separate one-shot step (`prisma migrate
deploy`); neither the API nor the worker performs migrations at startup.

### Health endpoints

| Endpoint      | Purpose                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health` | Liveness probe — process is up. No dependency checks; safe for frequent polling.                                                             |
| `GET /ready`  | Readiness probe — pings every configured database provider and queue backend; returns `200`/`503` with per-dependency status. Cached for 5s. |

Point orchestrator liveness probes at `/health` and readiness/gating probes
at `/ready`.

### Production deploy checklist

- Run `npx prisma migrate deploy` before rolling out new code (never
  `migrate dev` against production data).
- Provide `JWT_SECRET` (>= 32 chars, `openssl rand -hex 32`) and an explicit
  `EXPRESS_CORS_ORIGIN` as environment variables — startup fails fast on
  placeholders in `NODE_ENV=production`.
- Run **two processes** from the same image: `node dist/index.js` (API) and
  `node dist/worker.js emails maintenance` (worker). Scale workers
  independently; BullMQ handles distribution.
- SIGTERM/SIGINT trigger graceful shutdown (in-flight requests drain, workers
  finish current jobs) with a 10s force-exit timeout — keep your platform's
  termination grace period above that.

The API is available under `/api/v1`; interactive Scalar documentation is at
`/docs` and the OpenAPI document is at `/api/v1/openapi.json`.

For Bruno, open `bruno/` as a collection and select the `local` environment.
Run the **Login** request first: its post-response script stores the returned
JWT in the `token` secret automatically, which all private requests use for
authentication.

## 📁 Project Structure

The `src` directory is organized to reflect the Clean Architecture principles.

```
src/
├── core/                         # Core architectural components (DependencyContainer, RepositoryManager,
│                                 # UseCaseFactory, registry, and the startup validators).
├── errors/                       # Custom error classes.
├── http/                         # Express server, routes, and middlewares.
├── infrastructure/               # Manages connections to external services (DBs, queues).
├── jobScripts/                   # Self-contained background job scripts (e.g., for cleanup tasks).
├── lib/                          # Core libraries: the Job context object, UseCase base class, and
│                                 # shared guards like assertTenantScope.
├── modules/                      # Business logic, divided by domain.
│   ├── user/                     # Each module follows the same layout:
│   │   ├── {domain}.manifest.ts  # → stable use-case IDs, handlers, rules, repository bindings
│   │   ├── entities/             # → domain entities, interfaces, DTOs
│   │   ├── repository/           # → concrete repository implementation
│   │   └── useCases/{action}/    # → {Domain}{Action}UseCase.ts + JobInterface + rules
│   ├── audit/                    # audit.manifest.ts, entities/, repository/, useCases/
│   ├── auth/                     # Same layout (auth also has services/ for auth-specific logic)
│   └── ...                       # Other business modules.
├── services/                     # Cross-cutting concerns (config, logger, validation, email).
├── test-utils/                   # Shared test helpers (container/repository mocks, singleton resets).
├── types/                        # Global TypeScript type definitions.
├── utils/                        # Shared utilities (e.g., pagination helpers).
├── index.ts                      # API entry point.
└── worker.ts                     # Background job worker entry point.
```

## 🔑 Key Concepts

### Infrastructure Extensibility

Repository variants are selected through manifest bindings and database,
queue, and email provider registries. The complete contribution checklist is
in [Adding Infrastructure Providers](docs/adding-infrastructure.md).

Provider swaps are per-store mechanism changes, not distributed transaction
guarantees. The PostgreSQL `TransactionRunner` and the saga compensation
behavior are documented in [Transaction Strategy](docs/transactions.md).

### The Dependency Container

Located in `src/core/dependencyContainer.ts`, this singleton is the heart of the DI system. It instantiates and provides access to all repositories, services, and libraries.

- **Services**: The container provides access to application-wide services like the `JobService`.
- **Repositories**: It uses the `RepositoryManager` to provide use cases with the data access layer they need.
- **Libraries**: It centralizes external libraries like `argon2` or `dayjs`.

### The Infrastructure Managers

The infrastructure is managed by a set of specialized singletons located in `src/infrastructure/`:

- **`infrastructureManager`**: The main orchestrator. Its `initialize()` and `shutdown()` methods are called from the application's entry points (`index.ts` and `worker.ts`) to manage the lifecycle of all underlying services.
- **`databaseManager`**: Manages connections exclusively for databases (PostgreSQL, Redis, MongoDB).
- **`queueManager`**: Manages connections for the message queue system (BullMQ).

### The Repository Manager

Located in `src/core/repositoryManager.ts`, this component acts as a factory for all repositories. It is initialized by the Dependency Container and is responsible for creating repository instances and injecting them with the correct database client from the `DatabaseManager`.

### The Job Service and Worker

The background job system is designed for flexibility and separation of concerns:

- **`JobService`**: A simple, decoupled service whose only responsibility is to dispatch a job payload to a specific queue. It has no knowledge of what the job does or how it will be processed.
- **`worker.ts`**: The processor for background jobs. It inspects a `jobType` field in the payload to route the task to the correct handler. This allows it to process anything from a full-blown `UseCase` to a simple, self-contained `JobScript` (e.g., for database cleanup tasks).

### The Job Object

The `Job` class in `src/lib/Job.ts` is a per-request context object. It's created by a middleware at the start of a request and passed through the entire processing chain. It carries:

- **Input Data**: The sanitized payload from the request body, query, and params.
- **Metadata**: IP address, user agent, request ID, etc.
- **Authenticated User**: Populated by the `authMiddleware`.
- **A dedicated Logger**: A child logger instance with the request ID for easy tracing.

This pattern makes your use cases incredibly easy to test, as you can simply instantiate a `Job` with mock data instead of simulating a full HTTP request.

## 📜 Available Scripts

- `npm run setup`: Creates `.env`, migrates and seeds PostgreSQL, then verifies the server starts.
- `npm run dev`: Starts the server in development mode with `tsx watch`.
- `npm run build`: Compiles the TypeScript code to JavaScript in the `dist/` folder.
- `npm run worker <queue_1> [queue_2] ...`: Starts a worker process to listen for jobs on one or more specified queues. Currently `emails` and `maintenance` are available (e.g., `npm run worker emails maintenance`).
- `npm start`: Starts the compiled application from the `dist/` folder.
- `npm test`: Runs the Vitest suite.
- `npm run test:watch`: Runs tests in watch mode.
- `npm run test:coverage`: Runs tests and generates a coverage report.
- `npm run typecheck`: Runs TypeScript type checking for source and test files.
- `npm run lint` / `npm run lint:fix`: Runs ESLint (with auto-fix for the latter).
- `npm run format`: Formats the code with Prettier.

## 🤝 Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for local
setup instructions and the step-by-step guide to adding a new module.

## 📝 License

This project is licensed under the MIT License. See the LICENSE file for details.

---

Happy Coding!
