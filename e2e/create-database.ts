/** Run before the Docker image starts (playwright.config.ts): the image migrates its database at once, before global setup. */
import { ensureTestDatabase } from "./database";

void ensureTestDatabase();
