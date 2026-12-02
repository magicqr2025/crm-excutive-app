import { useState } from 'react'
import { Bot, Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { BASE_URL } from '@/lib/apiClient'

/** The address AI assistants connect to: the CRM server, ending in /mcp. */
const mcpUrl = () => `${BASE_URL.replace(/\/$/, '')}/mcp`

const APPS: { name: string; steps: string[] }[] = [
  {
    name: 'Claude (claude.ai and Claude Desktop)',
    steps: [
      'Open Settings → Connectors and choose Add custom connector. (On a Team or Enterprise plan an owner adds it once under Organization settings → Connectors.)',
      'Give it a name, paste the server URL above, leave any advanced OAuth fields empty, and press Add.',
      'Press Connect next to it and sign in on the CRM page.',
      'In a new chat, open the tools menu and make sure the connector is switched on.',
    ],
  },
  {
    name: 'ChatGPT',
    steps: [
      'Open Settings → Apps & Connectors → Advanced settings and turn on Developer mode (paid plans; a workspace admin may need to allow it).',
      'Press Create. Give it a name, paste the server URL above, and choose OAuth as the authentication. Create it and sign in on the page that opens.',
      'In a new chat, open the + menu, choose Developer mode and switch the connector on.',
    ],
  },
  {
    name: 'Claude Code (terminal)',
    steps: ['Run: claude mcp add --transport http crm <the server URL>', 'Start claude, type /mcp, choose crm and select Authenticate. Your browser opens the sign-in page.'],
  },
  {
    name: 'Cursor',
    steps: ['Add the server URL under "url" for a server in ~/.cursor/mcp.json.', 'Open Cursor Settings → MCP, press Connect beside it and sign in.'],
  },
]

/** AI assistants (Claude, ChatGPT and others) connect to the CRM through its MCP address. */
export function McpCard() {
  const url = mcpUrl()
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setFailed(false)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFailed(true)
    }
  }

  return (
    <section className="rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
          <Bot size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-[var(--text-h)]">AI assistants (MCP)</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Connect Claude, ChatGPT, Cursor and other assistants, so you can ask them about your leads, follow-ups and tickets in plain words.</p>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-[var(--surface-hover)] p-3">
        <p className="text-[12px] font-medium text-[var(--text-muted)]">Your server URL</p>
        <code className="mt-1 block select-all break-all rounded-lg bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text-h)]">{url}</code>
        <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => void copy()}>
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy URL'}
        </Button>
        {failed && <p className="mt-1.5 text-[12px] text-[var(--warning)]">Copying was blocked here. Press and hold the address to select it.</p>}
      </div>

      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[13px] text-[var(--text)]">
        <li>Copy the server URL above.</li>
        <li>In your AI app, add a custom connector (or remote MCP server) and paste it.</li>
        <li>The app opens a CRM sign-in page. Use the Admin tab with your Business Admin email and password; team members use the Staff tab. There is no API key to make.</li>
      </ol>

      <div className="mt-3 space-y-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2.5 text-[12.5px] text-[var(--text-h)]">
        <p>
          <span className="font-semibold">The assistant works as the person who signs in</span>, with their role and permissions. An admin sign-in can see the whole business.
        </p>
        <p>Some things it can do change data or send WhatsApp messages. Most apps ask you to confirm them, so read each one before approving: they are real and the assistant can't undo them.</p>
      </div>

      <div className="mt-3 space-y-1.5">
        {APPS.map((app) => (
          <details key={app.name} className="group rounded-xl ring-1 ring-[var(--border)]">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[13.5px] font-medium text-[var(--text-h)]">{app.name}</summary>
            <ol className="list-decimal space-y-1 px-3 pb-3 pl-8 text-[12.5px] text-[var(--text)]">
              {app.steps.map((step) => (
                <li key={step} className="break-words">
                  {step}
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>

      <p className="mt-3 text-[12px] text-[var(--text-muted)]">
        To disconnect, remove the connector in the AI app. To cut access off at once, change the account's password or deactivate the staff member. The full guide, with troubleshooting, is in the admin web app: Control Panel → Integrations → MCP.
      </p>
    </section>
  )
}
