// ACT: 多租户云存储当前未开放；个人模式无云存储，返回 undefined，协作与文件操作回退到本地数据目录。
export function cloudStorageRoot() { return undefined; }
