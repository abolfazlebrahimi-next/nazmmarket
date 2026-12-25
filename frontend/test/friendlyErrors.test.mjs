import test from 'node:test';
import assert from 'node:assert/strict';
import {userFacingError,SERVICE_ERROR} from '../../shared/userFacingError.mjs';
import {validNationalId} from '../../shared/nationalId.mjs';
import {validNationalId as serverValid} from '../../backend/courier-profile.js';
test('technical failures are friendly while actionable validation stays specific',()=>{
 for(const [message,status] of [['SQL error ER_ACCESS_DENIED',500],['بک‌اند را ری‌استارت کنید',409],['Failed to fetch',undefined],['مشکل ارسال مدارک',503]])assert.equal(userFacingError(message,status),SERVICE_ERROR);
 assert.equal(userFacingError('کد ملی معتبر نیست.',400),'کد ملی معتبر نیست.');
 assert.equal(userFacingError('کد تأیید اشتباه است.',401),'کد تأیید اشتباه است.');
});
test('early national ID validation matches server checksum',()=>{
 for(const id of ['0000000000','1111111111','1234567890','0013547899','0084575948','123','۱۲۳۴۵۶۷۸۹۰']) assert.equal(validNationalId(id),serverValid(id));
 for(let i=0;i<1000;i++){const id=String(i*982451).padStart(10,'0');assert.equal(validNationalId(id),serverValid(id));}
});
