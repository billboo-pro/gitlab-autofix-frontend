// Object form is intentional: string shorthand would rewrite the browser Host.
// Do not add rewrite, cookieDomainRewrite, Origin rewriting or forwarded trust.
export const localServer = {
  host: 'localhost',
  port: 5173,
  strictPort: true,
  allowedHosts: ['localhost'],
  proxy: {
    '/api': {
      target: 'http://127.0.0.1:5001',
      changeOrigin: false,
    },
  },
}
