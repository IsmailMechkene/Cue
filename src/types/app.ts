
export type ActiveApplication = {
  /** Human-readable application name, such as "Visual Studio Code". */
  name: string;

  /** Title of the application's foreground window. */
  windowTitle: string;

  /** Optional executable name, such as "Code.exe". */
  processName?: string;
};
