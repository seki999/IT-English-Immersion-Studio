import type { GraphEdge, GraphNode } from '@/engines/SceneEngine/renderer'
import type { OfficeConfig, Scene3D } from '@/types/schema'

export function sceneGraph(s: Scene3D, lang: 'en' | 'zh' | 'mixed'): { nodes: GraphNode[]; edges: GraphEdge[] } {
  return {
    nodes: s.nodes.map((n) => ({
      id: n.id,
      label: lang === 'zh' ? n.label.zh : n.label.en,
      sublabel: lang === 'mixed' ? n.label.zh : undefined,
      color: n.color,
      shape: n.shape,
      position: n.position,
      size: n.size,
      layer: n.layer,
    })),
    edges: s.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, label: e.label, style: e.style, color: e.color })),
  }
}

export function officeGraph(o: OfficeConfig, lang: 'en' | 'zh' | 'mixed'): { nodes: GraphNode[]; edges: GraphEdge[] } {
  return {
    nodes: o.buildings.map((b) => ({
      id: b.id,
      label: lang === 'zh' ? b.name.zh : b.name.en,
      sublabel: lang === 'mixed' ? b.name.zh : undefined,
      color: b.color,
      shape: 'box' as const,
      position: [b.position[0], b.size[1] / 2 + b.floor * 4, b.position[1]] as [number, number, number],
      size: b.size,
      layer: b.layer,
    })),
    edges: o.relations.map((r, i) => ({ id: `rel-${i}`, from: r.from, to: r.to, label: lang === 'zh' ? r.label.zh : r.label.en, style: 'dashed' as const })),
  }
}

export function download(filename: string, data: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function fmtMinutes(min: number) {
  if (min < 1) return '<1 min'
  if (min < 60) return `${Math.round(min)} min`
  return `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`
}
