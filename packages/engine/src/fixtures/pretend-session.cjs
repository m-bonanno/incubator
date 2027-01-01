// A session in the container of the stand-in: it is ready, and each turn ends at once.
const { createInterface } = require('node:readline');

module.exports = () => {
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what } = JSON.parse(line);
    tell(what === 'begin' ? { is: 'ready' } : { is: 'ended', how: 'done' });
  });
};
