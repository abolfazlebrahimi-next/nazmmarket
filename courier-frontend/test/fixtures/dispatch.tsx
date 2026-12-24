import React from 'react';
import {createRoot} from 'react-dom/client';
import DispatchMap from '../../src/DispatchMap';
createRoot(document.getElementById('root')!).render(<DispatchMap courier={{lat:35.967,lng:50.65,online:true} as any} orders={[]} onLocate={()=>{}} busy={false}/>);
