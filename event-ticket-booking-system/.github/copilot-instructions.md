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
