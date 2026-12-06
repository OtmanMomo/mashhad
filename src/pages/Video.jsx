import { Clapperboard, ExternalLink } from 'lucide-react'
import { Btn, Panel, PageHead } from '../components/ui'

const URL = 'https://otmanmomo.github.io/momo-studio/'

export default function VideoPage() {
  return (
    <div>
      <PageHead title="الفيديو" subtitle="الفيديو الآن في Momo Studio" />
      <Panel>
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <Clapperboard className="h-10 w-10 text-amber-400" />
          <p className="text-sm opacity-80">مونتاج الفيديو انتقل إلى Momo Studio.</p>
          <a href={URL} target="_blank" rel="noreferrer">
            <Btn><ExternalLink className="h-4 w-4" /> افتح Momo Studio</Btn>
          </a>
        </div>
      </Panel>
    </div>
  )
}
