import type { CSSProperties } from 'react'
import { OTHER_CATEGORY } from '@shared/constants'
import Badge from './Badge'

/**
 * 目录色相：同一目录（大类）固定同一颜色，其它目录保持中性灰。
 * 使用字符编码做稳定哈希，避免为 3000+ 小类手工维护颜色表。
 */
export function categoryHue(name: string): number {
  let hash = 0
  for (const char of name) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360
  }
  return hash
}

/** 分类徽标的色相变量；空目录或“其它”返回 null（走中性灰） */
export function categoryStyle(category: string | null, subcategory: string | null): CSSProperties | null {
  const base = category || subcategory || ''
  if (base === '' || base === OTHER_CATEGORY) return null
  return { '--category-hue': String(categoryHue(base)) } as CSSProperties
}

export interface CategoryBadgeProps {
  category: string | null
  subcategory: string | null
  className?: string
}

/** 名称前的分类徽标：优先小类，缺失时用大类，最后回落“其它” */
export default function CategoryBadge({
  category,
  subcategory,
  className = ''
}: CategoryBadgeProps): React.JSX.Element {
  const label = subcategory || category || OTHER_CATEGORY
  const style = categoryStyle(category, subcategory)
  return (
    <Badge
      tone="neutral"
      className={`${style ? 'category-badge' : ''} ${className}`}
      style={style ?? undefined}
    >
      {label}
    </Badge>
  )
}
