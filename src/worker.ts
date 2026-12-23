import { onShutdown } from './libs/shutdown'
import { startWorker } from './libs/worker'

onShutdown('worker', await startWorker())
