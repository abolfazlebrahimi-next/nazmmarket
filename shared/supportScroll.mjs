// Kept pure for regression tests. Open conversations are never hidden.
export function supportLauncherState(previous,current,visible){
 if(current<=0)return false;
 if(current>previous)return true;
 if(current<previous)return false;
 return visible;
}
