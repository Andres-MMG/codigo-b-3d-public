// The production copy separates cues (*…*) from spoken emphasis (**…**).
// Both web editions use the same scenes; the proof appendix follows the divider.
export function screenplay(markdown: string) {
  const [script] = markdown.replaceAll('\r\n', '\n').split('\n---')
  return script.split('\n### ').slice(1).map(scene => {
    const [heading, ...paragraphs] = scene.trim().split(/\n{2,}/)
    const [time, title] = heading.split(' · ')
    const lines = paragraphs.map(paragraph => ({
      style: paragraph.startsWith('**') ? 'quote' : paragraph.startsWith('*') ? 'cue' : 'body',
      text: paragraph.replace(/^\*+|\*+$/g, ''),
    }))
    return { time, title, lines }
  })
}
