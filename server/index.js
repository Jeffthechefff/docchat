import express from 'express';

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Server is alive',
  });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});