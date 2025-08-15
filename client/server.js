import { createServer } from 'vite';

async function startServer() {
  const server = await createServer({
    server: {
      port: 3000,
      host: '0.0.0.0',
    }
  });
  
  await server.listen();
  console.log(`Frontend server running at http://0.0.0.0:3000`);
}

startServer().catch(console.error);