import { electronPath } from './open-app.ts';

/** Asking for the path downloads Electron when it is missing: never inside a test's time. */
export default function setup(): void {
  electronPath();
}
