import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import NotificationFixture from '../../../shared/test/NotificationFixture';
createRoot(document.getElementById('root')!).render(<NotificationFixture/>);
