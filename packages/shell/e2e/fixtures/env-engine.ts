console.error(`The engine has ${JSON.stringify(Object.keys(process.env).sort())}.`);
await import('../../src/engine-entry.ts');
