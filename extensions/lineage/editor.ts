import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import type { JsonObject } from '@earendil-works/pi-durable'
import { isMissing } from '../../lib/errors.shared.ts'
import { exec } from '../../lib/exec.ts'

const KNOWN: Record<string, { name: string; app: string }> = {
  code: { name: 'VS Code', app: 'Visual Studio Code' },
  cursor: { name: 'Cursor', app: 'Cursor' },
  zed: { name: 'Zed', app: 'Zed' },
  zeditor: { name: 'Zed', app: 'Zed' },
}

const known = (command: string) => KNOWN[basename(command).toLowerCase()]

export function editorCommands(settings: JsonObject): string[] {
  const editor = settings.editor
  if (editor === undefined) return ['zeditor', 'zed']
  if (typeof editor !== 'string' || !editor.trim())
    throw new Error(
      'editor in ~/.ultimate/settings.json must be a command name or path, such as "code"',
    )
  return [editor.trim()]
}

export const editorName = (commands: string[]) => known(commands[0])?.name ?? commands[0]

type Run = (command: string, args: string[]) => Promise<void>

const launch: Run = (command, args) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })

const openApp: Run = async (command, args) => {
  await exec(command, args)
}

export async function openEditor(
  commands: string[],
  folder: string,
  { platform = process.platform, run = launch, open = openApp } = {},
): Promise<string> {
  for (const command of commands)
    try {
      await run(command, [folder])
      return command
    } catch (error) {
      if (!isMissing(error)) throw error
    }
  const app = platform === 'darwin' ? known(commands[0])?.app : undefined
  const missing = `${editorName(commands)} is not installed on this machine (no ${commands.join(' or ')} on PATH${app ? `, no ${app} app` : ''}); set "editor" in ~/.ultimate/settings.json to the command of the editor you use`
  if (app)
    try {
      await open('open', ['-a', app, folder])
      return app
    } catch (error) {
      throw new Error(missing, { cause: error })
    }
  throw new Error(missing)
}
