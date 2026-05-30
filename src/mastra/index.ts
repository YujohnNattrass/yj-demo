
import { Mastra } from '@mastra/core/mastra';
import { PinoLogger } from '@mastra/loggers';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from "@mastra/duckdb";
import { MastraCompositeStore } from '@mastra/core/storage';
import { MastraEditor } from '@mastra/editor';
import { createBuilderAgent } from '@mastra/editor/ee';
import { Observability, MastraStorageExporter, MastraPlatformExporter, SensitiveDataFilter } from '@mastra/observability';
import { weatherWorkflow } from './workflows/weather-workflow';
import { weatherAgent } from './agents/weather-agent';
import { toolCallAppropriatenessScorer, completenessScorer, translationScorer } from './scorers/weather-scorer';
import { initWorkOS } from './auth';

const workos = await initWorkOS();

export const mastra = new Mastra({
  workflows: { weatherWorkflow },
  agents: {
    builderAgent: createBuilderAgent(),
    weatherAgent,
  },
  scorers: { toolCallAppropriatenessScorer, completenessScorer, translationScorer },
  server: {
    auth: workos.mastraAuth,
    rbac: workos.rbacProvider,
    build: {
      swaggerUI: true,
    },
  },
  bundler: {
    sourcemap: true,
  },
  editor: new MastraEditor({
    builder: {
      enabled: true,
      features: {
        agent: {
          tools: true,
          agents: true,
          workflows: true,
          favorites: true,
          model: true,
          avatarUpload: true,
        },
      },
      configuration: {
        agent: {
          models: {
            allowed: [{ provider: 'openai' }, { provider: 'anthropic' }],
            default: {
              provider: 'openai',
              modelId: 'gpt-5.4',
            },
          },
          memory: {
            observationalMemory: true,
          },
          agents: { allowed: ['weather-agent'] },
          workflows: { allowed: ['weather-workflow'] },
        },
      },
    },
  }),
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({
      id: "mastra-storage",
      url: "file:./mastra.db",
    }),
    domains: {
      observability: await new DuckDBStore().getStore('observability'),
    }
  }),
  logger: new PinoLogger({
    name: 'Mastra',
    level: 'info',
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'mastra',
        exporters: [
          new MastraStorageExporter(), // Persists observability events to Mastra Storage
          new MastraPlatformExporter(), // Sends observability events to Mastra Platform (if MASTRA_PLATFORM_ACCESS_TOKEN is set)
        ],
        spanOutputProcessors: [
          new SensitiveDataFilter(), // Redacts sensitive data like passwords, tokens, keys
        ],
      },
    },
  }),
});
