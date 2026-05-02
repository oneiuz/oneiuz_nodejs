# Contributing to oneiuz

First of all, thank you for considering contributing to **oneiuz**! It's people like you that make the open-source community such an amazing place.

## 🛠 Development Setup

This repository uses **pnpm** and **Turborepo**.

1. **Clone the repository**:

   ```bash
   git clone https://github.com/oneiuz/oneiuz_nodejs.git
   cd oneiuz_nodejs
   ```

2. **Install dependencies**:

   ```bash
   pnpm install
   ```

3. **Build all packages**:

   ```bash
   pnpm run build
   ```

4. **Run tests**:
   ```bash
   pnpm run test
   ```

## 📂 Project Structure

- `packages/core`: Shared logic, base HTTP client, and common interfaces.
- `packages/payme`: Payme-specific implementation.

## 📝 Commit Guidelines

We use [Changesets](https://github.com/changesets/changesets) for versioning. If your change impacts the public API, please include a changeset:

```bash
pnpm changeset
```

Follow the prompts to describe your changes (patch, minor, or major).

## 🧪 Testing

Every public method must have a corresponding test file in the `src/__tests__/` directory. We use **Vitest** for testing.

```bash
# Run tests for a specific package
cd packages/payme
pnpm run test
```

## 🚀 Pull Request Process

1. Create a new branch for your feature or bugfix.
2. Ensure all tests pass and the code builds.
3. Include a changeset if necessary.
4. Submit a PR against the `main` branch.
