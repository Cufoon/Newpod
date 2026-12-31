import React, { ReactNode } from 'react';
import type { ColumnItem } from './util';
import styles from './column.module.scss';

interface Props<T> {
  listData: ColumnItem<T>[];
  render: (item: T, index: number) => ReactNode;
}

type ColumnComponent = <T = unknown>(props: Props<T>) => React.JSX.Element;

const Column: ColumnComponent = ({ listData, render }) => {
  return (
    <div className={styles.column}>
      {listData.map((item) => {
        return render(item.item, item.index);
      })}
    </div>
  );
};

export default Column;
