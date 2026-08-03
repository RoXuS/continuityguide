declare module 'page' {
  interface Context {
    params: Record<string, string>;
    path: string;
    prev: Context | undefined;
  }

  interface Page {
    (path: string): void;
    (path: string, handler: (ctx: Context) => void): void;
    (handler: (ctx: Context) => void): void;
    start(options?: { click: boolean; autoStart: boolean }): void;
    show(path: string, options?: { replace?: boolean }): void;
  }

  const page: Page;

  export default page;
}
