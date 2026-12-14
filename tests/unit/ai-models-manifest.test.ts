import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), 'utf8')
}

interface ManifestEntry {
  sha256: string
  relPath: string
}

function parseManifest(content: string): ManifestEntry[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0 && !line.trimStart().startsWith('#'))
    .map((line) => {
      const m = /^([0-9a-f]{64})  (.+)$/.exec(line)
      if (!m) {
        throw new Error(
          `Invalid manifest line format (expected 64-hex, two spaces, repo-relative path): ${line}`
        )
      }
      return { sha256: m[1], relPath: m[2] }
    })
}

function extractConst(source: string, name: string): string {
  const m = new RegExp(`${name}\\s*=\\s*["']([0-9a-f]{64})["']`).exec(source)
  if (!m) throw new Error(`Could not find ${name} in source`)
  return m[1]
}

function extractField(source: string, key: string): string {
  const m = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(source)
  if (!m) throw new Error(`Could not find "${key}" in source`)
  return m[1]
}

describe('ai-validation/models.sha256 manifest contract', () => {
  it('contains >= 5 valid data lines with repo-relative paths and matches all repo registries', () => {
    const manifestRaw = readRepoFile('ai-validation/models.sha256')
    const entries = parseManifest(manifestRaw)

    expect(entries.length).toBeGreaterThanOrEqual(5)
    for (const entry of entries) {
      expect(entry.relPath.startsWith('ai-validation/')).toBe(true)
    }

    const orchestratorRegistry = readRepoFile('ai/orchestrator/app/registry.py')
    const aiCompose = readRepoFile('ai-compose.yml')

    const expectedModels = [
      {
        relPath: 'ai-validation/liodon/model/best.onnx',
        orchestratorConst: 'LIODON_EXPECTED_SHA256',
        engineFile: 'ai/engines/liodon/app/model.py',
      },
      {
        relPath:
          'ai-validation/meshsegnet/model/MeshSegNet_Max_15_classes_72samples_lr1e-2_best.zip',
        orchestratorConst: 'MESHSEGNET_MAX_EXPECTED_SHA256',
        engineFile: 'ai/engines/meshsegnet-max/app/model.py',
      },
      {
        relPath:
          'ai-validation/meshsegnet/model/MeshSegNet_Man_15_classes_72samples_lr1e-2_best.zip',
        orchestratorConst: 'MESHSEGNET_MAN_EXPECTED_SHA256',
        engineFile: 'ai/engines/meshsegnet-man/app/model.py',
      },
      {
        relPath: 'ai-validation/yolov8-8024/model/8024.pt',
        orchestratorConst: 'IMPLANT_EXPECTED_SHA256',
        engineFile: 'ai/engines/implant-ai/app/model.py',
      },
      {
        relPath: 'ai-validation/cldetection2023/model/model_pretrained_on_train_and_val.pth',
        orchestratorConst: 'ORTHODONTIC_EXPECTED_SHA256',
        engineFile: 'ai/engines/orthodontic-ai/app/model.py',
      },
    ]

    const byPath = new Map(entries.map((e) => [e.relPath, e.sha256]))

    for (const model of expectedModels) {
      const orchHash = extractConst(orchestratorRegistry, model.orchestratorConst)
      const engineSource = readRepoFile(model.engineFile)
      const engineHash = extractField(engineSource, 'expected_sha256')
      const engineFilename = extractField(engineSource, 'filename')

      expect(path.posix.basename(model.relPath)).toBe(engineFilename)
      expect(orchHash).toBe(engineHash)
      expect(aiCompose).toContain(engineHash)
      expect(byPath.get(model.relPath)).toBe(orchHash)
    }
  })
})
