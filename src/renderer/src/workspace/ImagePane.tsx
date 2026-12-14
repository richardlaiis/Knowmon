// One image tab: the image fitted to the pane, or at its actual size (scrolling). Like PDF tabs it stays mounted while
// hidden, and reloads when the file is replaced on disk.
import { useEffect, useState } from 'react'
import { assetUrl } from '../../../shared/assets'
import type { VaultChange } from '../../../shared/types'

export function ImagePane(props: { path: string; active: boolean }): React.JSX.Element {
  const { path, active } = props
  const [fit, setFit] = useState(true)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [failed, setFailed] = useState(false)
  // Bumped when the file changes on disk, so the browser fetches it again instead of using its cache
  const [version, setVersion] = useState(0)
  useEffect(
    () =>
      window.api.vault.onChange((c: VaultChange) => {
        if (c.path === path && c.type !== 'unlink') {
          setFailed(false)
          setVersion((v) => v + 1)
        }
      }),
    [path]
  )
  const src = version ? `${assetUrl(path)}?v=${version}` : assetUrl(path)

  return (
    <div className="note-pane image-pane" style={active ? undefined : { display: 'none' }}>
      <div className="note-title">
        <span className="note-path">{path}</span>
      </div>
      <div className="pdf-toolbar image-toolbar">
        <span className="image-size">
          {size ? `${size.w} × ${size.h} px` : failed ? '' : 'Loading…'}
        </span>
        <button
          className="mode-toggle"
          onClick={() => setFit((f) => !f)}
          disabled={failed}
          title={fit ? 'Show the image at its actual size' : 'Fit the image to the window'}
        >
          {fit ? '100%' : 'Fit'}
        </button>
      </div>
      {failed ? (
        <div className="pdf-message error">Image not found: {path}</div>
      ) : (
        <div className={`image-view ${fit ? 'fit' : 'actual'}`}>
          <img
            src={src}
            alt={path}
            draggable={false}
            onLoad={(e) =>
              setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
            }
            onError={() => setFailed(true)}
          />
        </div>
      )}
    </div>
  )
}
