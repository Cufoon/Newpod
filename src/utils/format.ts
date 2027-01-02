/** 用于列表中展示「最近同步」的简短时刻（HH:mm） */
export const formatClock = (date: Date): string =>
  date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
