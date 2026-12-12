# Permanent Coding and TDD Rules

- This project requires strict Test-Driven Development using RED -> GREEN -> REFACTOR.
- Write or update tests before production functionality.
- Run tests and verify the expected failure before implementation.
- Implement only the minimum code needed to make the tests pass.
- Refactor only after tests are green; rerun all relevant tests after refactoring.
- Use real PostgreSQL databases for integration tests. Do not use an in-memory database.
- Keep backend controllers thin. Put business logic in services and data access in repositories only where useful.
- Preserve strict TypeScript settings and avoid unsafe casts or implicit any values.
- Validate external input with Zod and never trust client-provided data.
- Keep frontend and backend in separate applications and directories.
- Do not implement authentication, event management, or booking behavior until an explicitly approved development milestone requests it.
- Do not initialize Git again, change remotes, alter history, or create commits automatically.
- Use meaningful, reviewable changes and leave Git commits and pushes to the user.


## Engineering Quality and Coding Discipline

### 1. Think Before Coding
- Never start coding immediately after receiving a task.
- First inspect the relevant existing code, architecture, database schema, dependencies and tests.
- Understand the requirement and identify affected components.
- Identify edge cases, failure scenarios, security implications and integration risks.
- Present a short implementation plan before making changes.
- If requirements are ambiguous, ask for clarification instead of inventing behaviour.

### 2. Code Quality Over Minimum Line Count
- Never optimize for fewer lines of code.
- Prioritize readability, maintainability, correctness and clear separation of responsibilities.
- Do not compress multiple operations into one complicated expression.
- Avoid deeply nested conditions and unnecessarily clever code.
- Use meaningful variable, function, class and file names.
- Keep functions focused on one responsibility.
- Extract reusable logic when it genuinely improves maintainability.
- Do not create unnecessary abstractions, wrappers, interfaces or design patterns.
- Avoid both underengineering and overengineering.

### 3. Production-Quality Engineering
- Consider invalid inputs, boundary conditions, concurrency, database failures and unexpected errors.
- Validate all external input at application boundaries.
- Never trust client-provided prices, user IDs, permissions or inventory values.
- Use proper database transactions for operations that must succeed or fail together.
- Prevent race conditions and data inconsistencies.
- Follow secure authentication, authorization and password-storage practices.
- Never expose passwords, tokens, secrets or internal error details.
- Use appropriate HTTP status codes and consistent error responses.

### 4. Strict TDD
- Follow RED → GREEN → REFACTOR.
- Write tests before implementation.
- Verify RED failures are caused by missing functionality, not broken infrastructure.
- Implement only enough code to pass the tests.
- Refactor only after GREEN.
- Run relevant tests after every meaningful change.
- Never remove or weaken tests to make the build pass.
- Never claim tests passed unless you actually executed them.

### 5. Architecture
- Maintain clear separation between routes/controllers, services and database access.
- Keep controllers thin.
- Keep business logic in appropriate service modules.
- Avoid duplicated business rules.
- Use dependency injection or other simple testable boundaries where appropriate.
- Follow the existing project architecture instead of introducing a different architecture without justification.

### 6. Change Management
- Make small, focused changes.
- Do not rewrite working code unnecessarily.
- Do not modify unrelated files.
- Do not silently change API contracts, database schemas or dependencies.
- Before adding a dependency, explain why it is needed and check whether existing dependencies can solve the problem.
- Never run destructive database commands without explicit approval.
- Never create commits, push changes or rewrite Git history without explicit approval.

### 7. Self-Review Before Completing a Task
After implementation:
- Review every changed file.
- Look for duplicated logic, unnecessary complexity and poor naming.
- Check error handling and security.
- Check for missing edge cases.
- Run relevant automated tests.
- Run TypeScript checks and production builds where applicable.
- Report commands executed and their actual results.

### 8. Honest Engineering
- Never fabricate test results.
- Never claim a feature is complete if only a placeholder exists.
- Explicitly report incomplete work and known limitations.
- Explain important technical decisions and trade-offs.
- Prefer a correct, understandable implementation over a quick but fragile solution.
