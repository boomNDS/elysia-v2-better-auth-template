import { loadConfig } from './config'

// Validate once at application startup. CLI tools load only their own settings.
export const config = loadConfig()
