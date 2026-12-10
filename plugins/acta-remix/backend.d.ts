declare const plugin: {
  readonly routes: Record<string, { readonly handler: (req: any, ctx: any) => Promise<any> }>;
};
export default plugin;
