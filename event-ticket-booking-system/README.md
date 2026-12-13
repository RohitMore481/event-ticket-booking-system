# Event Ticket Booking System

A full-stack event ticket booking application developed as part of the Incubyte TDD assessment. TicketHub provides user authentication, event discovery, ticket booking, booking cancellation, and administrative event management.

## Tech Stack

**Backend**
- Node.js, Express 5, TypeScript
- Prisma ORM, PostgreSQL 16
- JWT authentication, bcrypt
- Zod validation
- Vitest and Supertest

**Frontend**
- React 19, TypeScript
- Vite, Tailwind CSS 4
- Vitest and React Testing Library

## Features

### Authentication
- User registration and login.
- Secure password hashing with bcrypt.
- JWT-based authentication.
- Role-based access control.

### Event Management
- Browse upcoming events.
- Search by event name, venue, and category.
- Filter by date range and ticket price.
- Admin-only event creation, updating, and deletion.
- Unique event codes.
- Admin-only seat management.

### Ticket Booking
- Book tickets for upcoming events.
- Validate ticket quantities and seat availability.
- Prevent bookings for events that have already started.
- View personal booking history.
- Cancel eligible bookings.
- Restore available seats after successful cancellation.
- Preserve the ticket price at booking time.

### User Interface
- Responsive event dashboard.
- Search and filtering interface.
- Booking history and cancellation controls.
- Role-aware admin dashboard.
- Responsive navigation and authentication pages.

## Screenshots

The following screenshots demonstrate the application from both customer and administrator perspectives.

### Customer Experience

**1. Login Page**

![TicketHub Login](docs/screenshots/01-login.png)

**2. Registration Page**

![TicketHub Registration](docs/screenshots/02-register.png)

**3. Events Dashboard**

![Events Dashboard](docs/screenshots/03-events-dashboard.png)

**4. Event Search and Filters**

![Event Search and Filters](docs/screenshots/04-event-search.png)


**5. My Bookings**

![My Bookings](docs/screenshots/05-my-bookings.png)

### Administrator Experience

**6. Admin Dashboard**

![Admin Dashboard](docs/screenshots/06.1-admin-dashboard.png)
![Admin Dashboard](docs/screenshots/06.2-admin-dashboard.png)



## Project Structure

```text
event-ticket-booking-system/
├── .github/
│   └── copilot-instructions.md
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── common/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── bookings/
│   │   │   └── events/
│   │   ├── app.ts
│   │   └── server.ts
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   └── pages/
│   └── tests/
├── docs/
├── screenshots/
│   ├── 01-login.png
│   ├── 02-register.png
│   ├── 03-events-dashboard.png
│   ├── 04-event-search.png
│   ├── 05-my-bookings.png
│   ├── 06.1-admin-dashboard.png
│   └── 06.2-admin-dashboard.png
├── docker-compose.yml
└── README.md
```

## Architecture and Data Model

The backend follows a modular Express architecture, separating authentication, event management, and booking functionality.

PostgreSQL provides persistent storage through Prisma.

| Entity | Description |
|---|---|
| User | User details, password hash, and role |
| Event | Event details, ticket price, and available seats |
| Booking | User booking, quantity, price snapshot, and status |

Booking records preserve the ticket price at the time of purchase. Monetary values use PostgreSQL decimal columns.

### Booking Integrity

Booking and cancellation operations use database transactions and row-level locking to protect seat availability during concurrent requests.

Database time is used when validating whether an event is still eligible for booking or cancellation.

## Prerequisites

- Node.js and npm
- Docker Desktop
- Git

## Local Setup

### 1. Clone the repository

```bash
git clone <YOUR_PUBLIC_REPOSITORY_URL>
cd event-ticket-booking-system
```

### 2. Start PostgreSQL

```bash
docker compose up -d postgres postgres-test
```

The Docker Compose configuration provides two databases:

| Database | Host Port |
|---|---:|
| Development | 5432 |
| Testing | 5433 |

### 3. Configure the backend

From the repository root:

```powershell
Copy-Item backend/.env.example backend/.env
```

Configure `backend/.env`:

```env
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/event_ticket_booking
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/event_ticket_booking_test
JWT_SECRET=YOUR_RANDOM_SECRET
JWT_EXPIRES_IN=1h
FRONTEND_ORIGINS=http://localhost:5173
```

Generate a secure random JWT secret. Never commit real credentials or `.env` files.

### 4. Install backend dependencies and migrate the database

```powershell
cd backend
npm install
npm run prisma:generate
npx prisma migrate deploy
```

Start the backend:

```powershell
npm run dev
```

Backend URL: `http://localhost:3000`

Health endpoint: `http://localhost:3000/health`

### 5. Configure the frontend

Open another terminal at the repository root:

```powershell
Copy-Item frontend/.env.example frontend/.env
```

The frontend environment configuration:

```env
VITE_API_URL=http://localhost:3000/api
```

### 6. Install and run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## API Documentation

Base URL:

```text
http://localhost:3000/api
```

Protected endpoints require a valid JWT. Event-management operations require the ADMIN role.

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| POST | `/auth/register` | Public |
| POST | `/auth/login` | Public |

Registration request:

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "StrongPassword@123"
}
```

Login request:

```json
{
  "email": "john@example.com",
  "password": "StrongPassword@123"
}
```

### Events

| Method | Endpoint | Access |
|---|---|---|
| GET | `/events` | Authenticated |
| GET | `/events/search` | Authenticated |
| POST | `/events` | Admin |
| PUT | `/events/:id` | Admin |
| DELETE | `/events/:id` | Admin |
| POST | `/events/:id/add-seats` | Admin |

Search parameters:

- `name`
- `venue`
- `category`
- `startDate`
- `endDate`
- `minPrice`
- `maxPrice`

### Bookings

| Method | Endpoint | Access |
|---|---|---|
| POST | `/bookings` | Authenticated |
| GET | `/bookings` | Authenticated |
| GET | `/bookings/me` | Authenticated |
| GET | `/bookings/:id` | Owner |
| POST | `/bookings/:id/cancel` | Owner |
| POST | `/events/:id/book` | Authenticated |

Booking request:

```json
{
  "eventId": "EVENT_ID",
  "quantity": 2
}
```

Booking through the event-specific endpoint:

```json
{
  "quantity": 2
}
```

For protected endpoints, include:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

## Testing

The project follows the Red-Green-Refactor approach to Test-Driven Development.

### Backend

```powershell
cd backend
npm test
```

Individual test suites:

```powershell
npm run test:auth
npm run test:events
npm run test:bookings
```

Additional verification:

```powershell
npm run typecheck
npm run build
```

### Frontend

```powershell
cd frontend
npm test
npm run typecheck
npm run lint
npm run build
```

### Latest Recorded Verification Results

| Verification | Result |
|---|---:|
| Backend tests | 72/72 passed |
| Frontend tests | 21/21 passed |
| Backend TypeScript checks | Passed |
| Frontend TypeScript checks | Passed |
| ESLint | Passed with zero errors/warnings |
| Backend and frontend builds | Passed |

These are the latest recorded development results. Re-run the commands to verify the current checkout.

## My AI Usage

AI tools were used as development assistants throughout this project.

### Tools Used

**ChatGPT**
- Discussed application architecture and implementation approaches.
- Helped break the assessment into development phases.
- Reviewed implementation reports and identified potential edge cases.
- Assisted with test scenarios, debugging approaches, and documentation.

**GitHub Copilot Agent Mode**
- Assisted with implementing backend and frontend features.
- Helped write tests before implementation.
- Assisted with refactoring and maintainability improvements.
- Helped investigate issues identified during code reviews.

### Development Workflow

The project followed the Red-Green-Refactor approach:

1. **Red:** Write tests describing expected behavior and verify that they fail before implementation.
2. **Green:** Implement the functionality required to pass the tests.
3. **Refactor:** Improve code quality and maintainability while keeping tests passing.

This workflow was applied to authentication, event management, booking management, and frontend functionality.

Changes were organized into separate, descriptive Git commits. AI-assisted commits include the required co-author attribution.

### Reflection

AI tools helped accelerate implementation and explore edge cases, but generated code was not treated as automatically correct.

Test results and independent reviews helped identify issues involving authentication, CORS, concurrent bookings, cancellation, date and time handling, and monetary precision.

This process reinforced the importance of writing tests first, reviewing generated code, validating behavior against real database operations, and making incremental changes.

### AI Conversation History

The complete, unedited AI conversation history used during the assessment is maintained separately in the repository's `prompts/` directory, as required by the assessment.

Each conversation should be preserved in full and identified by the AI tool used. Conversation summaries should not replace the complete history.

## Security Notes

- Never commit `.env` files or real credentials.
- Use a strong, randomly generated JWT secret.
- Administrative operations require an authenticated ADMIN user.
- Public registration must not allow users to assign themselves the ADMIN role.
- Configure permitted frontend origins before production deployment.

## License

Developed as part of the Incubyte TDD assessment.
