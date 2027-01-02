// When a stand-in was asked for something, and when it ended: a test of the app that waited in vain
// keeps it. One that was killed, or still runs, has no end.
const { appendFileSync } = require('node:fs');
const { join } = require('node:path');

module.exports = function note(folder, what) {
  const say = (at, is) => {
    appendFileSync(join(folder, 'when.log'), `${new Date(at).toISOString()} ${what} ${is}\n`);
  };
  say(performance.timeOrigin, 'began');
  process.on('exit', () => say(Date.now(), 'ended'));
};
