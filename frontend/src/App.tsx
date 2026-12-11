import { RouterProvider, useRouter } from './lib/router'
import { UiProvider } from './lib/ui-store'
import { Shell } from './components/Shell'
import { CommandPalette } from './components/CommandPalette'
import { EvidenceDrawer } from './components/EvidenceDrawer'
import CommandCenter from './views/CommandCenter'
import KnowledgeGraph from './views/KnowledgeGraph'
import AccountBriefs from './views/AccountBriefs'
import Territory from './views/Territory'
import Leads from './views/Leads'
import Signals from './views/Signals'
import Resolution from './views/Resolution'
import Ingest from './views/Ingest'
import { Empty } from './components/ui'
import { Link } from './lib/router'

function Routes() {
  const { path } = useRouter()
  if (path === '/' || path === '/index.html') return <CommandCenter />
  if (path.startsWith('/graph')) return <KnowledgeGraph />
  if (path.startsWith('/briefs')) {
    const id = Number(path.split('/')[2])
    return <AccountBriefs accountId={Number.isFinite(id) && id > 0 ? id : null} />
  }
  if (path.startsWith('/territory')) return <Territory />
  if (path.startsWith('/leads')) return <Leads />
  if (path.startsWith('/signals')) return <Signals />
  if (path.startsWith('/resolution')) return <Resolution />
  if (path.startsWith('/ingest')) return <Ingest />
  return <Empty>Page not found. <Link to="/" className="text-cobalt underline">Back to Command Center</Link></Empty>
}

export default function App() {
  return (
    <RouterProvider>
      <UiProvider>
        <Shell>
          <Routes />
        </Shell>
        <CommandPalette />
        <EvidenceDrawer />
      </UiProvider>
    </RouterProvider>
  )
}
