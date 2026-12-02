import { Fragment, useMemo } from 'react';

import { parseVerseLabel } from '../../lib/bible/verse';
import { LastVerseSegmentsContext } from './contexts';
import { defaultUSFMComponents } from './default-components';
import { parseUSFMCached } from './parser';
import { selectChapter } from './select-chapter';
import './usfm.css';

import type {
  USFMComponents,
  USFMDocument,
  USFMMarkerNode,
  USFMNode,
  USFMNodeCategory,
} from './types';

export interface USFMRendererProps {
  usfm: string;
  chapter?: number;
  components?: USFMComponents;
  className?: string;
}

function RenderMarker({
  node,
  components,
}: {
  node: USFMMarkerNode;
  components: USFMComponents;
}) {
  const Component =
    components[node.marker as USFMNodeCategory] ??
    components[node.category] ??
    components.unknown ??
    Fragment;

  const children = node.children.map((child, index) => (
    <RenderNode
      key={`${child.type === 'marker' ? child.marker : 'text'}-${index}`}
      node={child}
      components={components}
    />
  ));

  if (Component === Fragment) return <>{children}</>;

  return (
    <Component
      node={node}
      marker={node.marker}
      category={node.category}
      argument={node.argument}
      attributes={node.attributes}
    >
      {children}
    </Component>
  );
}

function RenderNode({
  node,
  components,
}: {
  node: USFMNode;
  components: USFMComponents;
}) {
  if (node.type === 'text') return node.value;
  return <RenderMarker node={node} components={components} />;
}

function RenderDocument({
  document,
  components,
}: {
  document: USFMDocument;
  components: USFMComponents;
}) {
  const Component = components.document;
  const children = document.children.map((node, index) => (
    <RenderNode
      key={`${node.type === 'marker' ? node.marker : 'text'}-${index}`}
      node={node}
      components={components}
    />
  ));

  if (!Component) return <>{children}</>;
  return <Component document={document}>{children}</Component>;
}

/**
 * Renders a USFM book or chapter. Components can be supplied by marker name
 * (such as `v` or `w`) or by category (such as `verse` or `word`).
 */
export function USFMRenderer({
  usfm,
  chapter,
  components: componentOverrides,
  className,
}: USFMRendererProps) {
  const document = useMemo(
    () => selectChapter(parseUSFMCached(usfm), chapter),
    [chapter, usfm],
  );
  const components = {
    ...defaultUSFMComponents,
    ...componentOverrides,
  };
  const lastSegments = new Map<string, USFMMarkerNode>();
  function collectSegments(nodes: USFMNode[], chapterNumber = 0) {
    for (const node of nodes) {
      if (node.type !== 'marker') continue;
      const currentChapter =
        node.category === 'chapter' ? Number(node.argument) : chapterNumber;
      const argument =
        node.category === 'verse'
          ? node.argument
          : node.continuationVerseArgument;
      const verse = argument && parseVerseLabel(argument);
      if (currentChapter && verse)
        lastSegments.set(`${currentChapter}:${verse}`, node);
      collectSegments(node.children, currentChapter);
    }
  }
  collectSegments(document.children);

  return (
    <div className={className}>
      <LastVerseSegmentsContext value={new Set(lastSegments.values())}>
        <RenderDocument document={document} components={components} />
      </LastVerseSegmentsContext>
    </div>
  );
}
