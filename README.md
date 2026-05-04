# oneiuz

**oneiuz** is a high-performance, production-ready SDK for Uzbekistan payment providers and government APIs. It provides a unified interface and robust error handling for integrating local services through a single package.

[![CI](https://github.com/oneiuz/oneiuz_nodejs/actions/workflows/ci.yml/badge.svg)](https://github.com/oneiuz/oneiuz_nodejs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 📦 Installation

Using pnpm (recommended):

```bash
pnpm add oneiuz
```

Or using npm:

```bash
npm install oneiuz
```

## 🚀 Quick Start

### Basic Usage (Payme)

```typescript
import { PaymeClient } from 'oneiuz';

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
