import { config } from './config.js';
import app from './server.js';

app.listen(config.port, () => console.log(`YDK Coaching site running on http://localhost:${config.port}`));
