// The graph laid out for printing: one page, vector SVG from graphSvg's model
import { useLayoutEffect } from 'react'
import type { SvgModel } from './graphSvg'

export interface GraphPrintProps {
  model: SvgModel
  caption: string
  onReady: () => void
}

export function GraphPrint({ model, caption, onReady }: GraphPrintProps): React.JSX.Element {
  useLayoutEffect(() => onReady(), [onReady])
  const { x, y, width, height } = model.viewBox
  return (
    <div className="print-graph">
      <p className="print-caption">{caption}</p>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${x} ${y} ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <g strokeLinecap="round">
          {model.lines.map((l, i) => (
            <line
              key={i}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              stroke={l.stroke}
              strokeWidth={l.width}
              strokeOpacity={l.opacity}
              strokeDasharray={l.dash}
            />
          ))}
        </g>
        <g>
          {model.circles.map((c, i) => (
            <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill={c.fill} />
          ))}
        </g>
        <g
          fontSize={model.fontSize}
          fill={model.labelColor}
          stroke={model.outline}
          strokeWidth={4}
          strokeLinejoin="round"
          paintOrder="stroke"
          textAnchor="middle"
          dominantBaseline="hanging"
        >
          {model.labels.map((l, i) => (
            <text key={i} x={l.x} y={l.y} fontWeight={l.bold ? 'bold' : undefined}>
              {l.text}
            </text>
          ))}
        </g>
      </svg>
    </div>
  )
}
