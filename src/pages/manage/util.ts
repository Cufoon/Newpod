import { Dnspod } from '$service/dnspod';

const commonSorterType = (
  a: Dnspod.RecordListItem,
  b: Dnspod.RecordListItem
) => {
  const aType = a.Type ?? '';
  const bType = b.Type ?? '';
  if (aType === 'NS') {
    if (bType === 'NS') return commonSorterRest(a, b);
    return -1;
  }
  if (bType === 'NS') return 1;
  if (aType === 'A') {
    if (bType === 'A') return commonSorterRest(a, b);
    return -1;
  }
  if (bType === 'A') return 1;
  if (aType === 'AAAA') {
    if (bType === 'AAAA') return commonSorterRest(a, b);
    return -1;
  }
  if (bType === 'AAAA') return 1;
  if (aType === 'HTTPS') {
    if (bType === 'HTTPS') return commonSorterRest(a, b);
    return -1;
  }
  if (bType === 'HTTPS') return 1;
  if (aType < bType) return -1;
  if (aType > bType) return 1;
  return commonSorterRest(a, b);
};

const commonSorterRest = (
  a: Dnspod.RecordListItem,
  b: Dnspod.RecordListItem
) => {
  const aWeight = a.Weight ?? 0;
  const bWeight = b.Weight ?? 0;
  if (aWeight < bWeight) return -1;
  if (aWeight > bWeight) return 1;
  const aValue = a.Value ?? '';
  const bValue = b.Value ?? '';
  if (aValue < bValue) return -1;
  if (aValue > bValue) return 1;
  return 0;
};

export const recordListSorter = (
  a: Dnspod.RecordListItem,
  b: Dnspod.RecordListItem
) => {
  const aStatus = a.Status ?? '';
  const bStatus = b.Status ?? '';
  if (aStatus === 'DISABLE') {
    if (bStatus === 'DISABLE') return commonSorterType(a, b);
    return 1;
  }
  if (bStatus === 'DISABLE') return -1;
  const aName = a.Name ?? '';
  const bName = b.Name ?? '';
  if (aName === '@') {
    if (bName === '@') return commonSorterType(a, b);
    return -1;
  }
  if (bName === '@') return 1;
  if (aName === 'www') {
    if (bName === 'www') return commonSorterType(a, b);
    return -1;
  }
  if (bName === 'www') return 1;
  if (aName < bName) return -1;
  if (aName > bName) return 1;
  return commonSorterType(a, b);
};

const exceptedDomains: { [index: string]: boolean } = {
  _domainkey: true,
  ['_acme-challenge']: true,
  ['cufoon-newpod-mail-service']: true,
  ['cufoon-newpod-cert-application']: true
};

export const isExceptedSubDomain = (a: string): boolean => {
  if (a[0] === '_') {
    return true;
  }
  return exceptedDomains[a.toLocaleLowerCase()] === true;
};

export const notExceptedSubDomain = (a: string): boolean =>
  !isExceptedSubDomain(a);

export const isEmailRecord = (name: string, type: string, value: string) => {
  return (
    type.toLocaleLowerCase() === 'mx' ||
    name.indexOf('_domainkey') > -1 ||
    name.startsWith('feishu') ||
    value.startsWith('v=spf1')
  );
};

export class KeepOrderSet<T> {
  arr: T[];
  updateListener: ((...all: any[]) => any)[];

  constructor(listeners: ((...all: any[]) => any)[]) {
    this.arr = [];
    this.updateListener = [...listeners];
  }

  onUpdate() {
    this.updateListener.forEach((item) => {
      item();
    });
  }

  exist(v: T): boolean {
    if (this.arr.length === 0) {
      return false;
    }
    let start = 0;
    let end = this.arr.length - 1;
    let middle = Math.floor((start + end) / 2);
    while (start <= end) {
      if (v === (this.arr[middle] as T)) {
        return true;
      } else if (v > (this.arr[middle] as T)) {
        start = middle + 1;
      } else {
        end = middle - 1;
      }
      middle = Math.floor((start + end) / 2);
    }
    return false;
  }

  insert(v: T): void {
    if (this.arr.length === 0) {
      this.arr.push(v);
      this.onUpdate();
      console.log('insert', v, this.arr);
      return;
    }
    let start = 0;
    let end = this.arr.length - 1;
    let middle = Math.floor((start + end) / 2);
    while (start <= end) {
      if (v === (this.arr[middle] as T)) {
        return;
      } else if (v > (this.arr[middle] as T)) {
        start = middle + 1;
      } else {
        end = middle - 1;
      }
      middle = Math.floor((start + end) / 2);
    }
    this.arr.splice(start, 0, v);
    this.onUpdate();
    console.log('insert', v, this.arr);
  }

  delete(v: T) {
    if (this.arr.length === 0) {
      return;
    }
    let start = 0;
    let end = this.arr.length - 1;
    let middle = Math.floor((start + end) / 2);
    while (start <= middle) {
      if (v === (this.arr[middle] as T)) {
        this.arr.splice(middle, 1);
        this.onUpdate();
        console.log('delete', v, this.arr);
        return;
      } else if (v > (this.arr[middle] as T)) {
        start = middle + 1;
      } else {
        end = middle - 1;
      }
      middle = Math.floor((start + end) / 2);
    }
  }

  getArr() {
    return this.arr;
  }
}
