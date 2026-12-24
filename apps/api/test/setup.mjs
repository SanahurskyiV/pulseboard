// @nestjs/throttler is CommonJS and require()s NestJS, which is ESM. Jest cannot do that while
// NestJS itself is still loading, so load it fully before any test file.
import '@nestjs/common';
import '@nestjs/core';
