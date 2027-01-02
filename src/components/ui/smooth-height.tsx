import React, { useLayoutEffect, useRef } from 'react';
import cx from 'classnames';
import styles from './smooth-height.module.scss';

export interface SmoothHeightProps {
  className?: string;
  children?: React.ReactNode;
}

/**
 * 平滑高度过渡容器：当内部内容高度变化（条件字段显隐、网格切换等）时，
 * 自动从当前高度过渡到新高度，避免表单或面板发生生硬的布局跳变。
 */
const SmoothHeight: React.FC<SmoothHeightProps> = ({ className, children }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;

    // 首次挂载时直接锁定当前高度，不播放入场高度动画
    box.style.transition = 'none';
    box.style.height = `${inner.offsetHeight}px`;
    void box.offsetHeight;
    box.style.removeProperty('transition');

    const observer = new ResizeObserver(() => {
      const next = inner.offsetHeight;
      const current = box.getBoundingClientRect().height;
      if (Math.abs(next - current) < 0.5) return;
      // 以当前渲染高度为起点，平滑过渡到新高度
      box.style.height = `${current}px`;
      void box.offsetHeight;
      box.style.height = `${next}px`;
    });

    observer.observe(inner);

    return () => {
      observer.disconnect();
      box.style.removeProperty('height');
    };
  }, []);

  return (
    <div ref={boxRef} className={cx(styles.box, className)}>
      <div ref={innerRef} className={styles.inner}>
        {children}
      </div>
    </div>
  );
};

export default SmoothHeight;
