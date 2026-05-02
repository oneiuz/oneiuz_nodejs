# oneiuz

**oneiuz** is a high-performance, production-ready collection of SDKs for Uzbekistan payment providers and government APIs. Built with TypeScript, it provides a unified interface and robust error handling for integrating local services.

[![CI](https://github.com/oneiuz/oneiuz_nodejs/actions/workflows/ci.yml/badge.svg)](https://github.com/oneiuz/oneiuz_nodejs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 📦 Packages

| Package                             | Version | Description                                   |
| ----------------------------------- | ------- | --------------------------------------------- |
| [`@oneiuz/core`](./packages/core)   | `0.1.0` | Shared HTTP client, types, and error classes. |
| [`@oneiuz/payme`](./packages/payme) | `0.1.0` | Payme (Paycom) SDK implementation.            |

## 🚀 Quick Start

### Installation

Using pnpm (recommended):

```bash
pnpm add @oneiuz/payme @oneiuz/core
```

### Basic Usage (Payme)

```typescript
import { PaymeClient } from '@oneiuz/payme';

const payme = new PaymeClient({
  merchantId: process.env.PAYME_MERCHANT_ID,
  secretKey: process.env.PAYME_SECRET_KEY,
  testMode: true,
});

async function createPayment() {
  const transaction = await payme.createTransaction({
    amount: { amount: 500000, currency: 'UZS' }, // 5,000 UZS
    orderId: 'ORD-123',
  });

  console.log('Transaction created:', transaction.id);
}
```

## 🛠 Features

- **Unified Interface**: Swap payment providers easily using the standard `PaymentProvider` interface.
- **Robust HTTP Client**: Built-in exponential backoff retries (on 429/5xx) and timeout handling.
- **Type Safe**: First-class TypeScript support with full type definitions.
- **Validation**: Strict input validation before requests reach the API.

## 🤝 Contributing

Contributions are welcome! Please read our [Contributing Guide](./CONTRIBUTING.md) to get started.

## 📄 License

MIT © [oneiuz contributors](https://github.com/oneiuz/oneiuz_nodejs/graphs/contributors)
