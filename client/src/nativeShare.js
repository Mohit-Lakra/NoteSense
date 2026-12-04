import {Capacitor,registerPlugin} from '@capacitor/core';
export const android = Capacitor.getPlatform()==='android';
export const share = registerPlugin('StudyShare');
