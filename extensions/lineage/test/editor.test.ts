import { expect, it } from 'vitest'
import { editorCommands, editorName, openEditor } from '../editor.ts'

const missing = () => Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' })

function runner(installed: string[]) {
  const calls: string[][] = []
  const run = async (command: string, args: string[]) => {
    calls.push([command, ...args])
    if (!installed.includes(command)) throw missing()
  }
  return { calls, run }
}

it('opens the folder with the editor setting, else Zed, and names it for the button', async () => {
  expect(editorCommands({})).toEqual(['zeditor', 'zed'])
  expect(editorCommands({ editor: 'code' })).toEqual(['code'])
  expect(editorName(['zeditor', 'zed'])).toBe('Zed')
  expect(editorName(['code'])).toBe('VS Code')
  expect(editorName(['/opt/homebrew/bin/cursor'])).toBe('Cursor')
  expect(editorName(['subl'])).toBe('subl')
  expect(() => editorCommands({ editor: 3 })).toThrow('editor in ~/.ultimate/settings.json')

  const zed = runner(['zed'])
  await expect(openEditor(['zeditor', 'zed'], '/p', { platform: 'linux', ...zed })).resolves.toBe(
    'zed',
  )
  expect(zed.calls).toEqual([
    ['zeditor', '/p'],
    ['zed', '/p'],
  ])
})

it('falls back to the app on macOS when a known command is off PATH, and names the editor when nothing opens', async () => {
  const { calls, run } = runner([])
  const open = async (command: string, args: string[]) => {
    calls.push([command, ...args])
  }
  await expect(openEditor(['code'], '/p', { platform: 'darwin', run, open })).resolves.toBe(
    'Visual Studio Code',
  )
  expect(calls).toEqual([
    ['code', '/p'],
    ['open', '-a', 'Visual Studio Code', '/p'],
  ])

  await expect(openEditor(['code'], '/p', { platform: 'linux', run })).rejects.toThrow(
    'VS Code is not installed on this machine (no code on PATH); set "editor"',
  )
  const noApp = async () => {
    throw new Error('Unable to find application named Cursor')
  }
  await expect(
    openEditor(['cursor'], '/p', { platform: 'darwin', run, open: noApp }),
  ).rejects.toThrow('Cursor is not installed on this machine (no cursor on PATH, no Cursor app)')
  const broken = async () => {
    throw Object.assign(new Error('spawn EACCES'), { code: 'EACCES' })
  }
  await expect(openEditor(['subl'], '/p', { platform: 'darwin', run: broken })).rejects.toThrow(
    'EACCES',
  )
})
