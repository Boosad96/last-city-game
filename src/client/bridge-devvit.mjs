import { getShareData, showShareSheet } from '@devvit/web/client';
export const shareData=getShareData;
export const share=(text,data)=>showShareSheet({title:'LAST CITY',text,data});
