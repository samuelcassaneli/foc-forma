import { describe, expect, it } from 'vitest';
import { loadProgress, monthlyRetention, trainedDates } from './trainingProgress';
import { groupWorkoutFeedback } from './workoutFeedback';
import type { WorkoutCheckin } from '../types/domain';
const checkin = (over: Partial<WorkoutCheckin>): WorkoutCheckin => ({ id: 'c', studentId: 's', workoutDayId: 'd', workoutExerciseId: 'w', exerciseId: 'e', completed: true, performedDate: '2026-12-01', actualLoadKg: 20, actualReps: '10', createdAt: '', ...over });
describe('real training progress', () => {
  it('counts unique completed days, including leap day, never partial/future months', () => {
    expect([...trainedDates([checkin({performedDate:'2024-02-29'}),checkin({performedDate:'2024-02-29'}),checkin({performedDate:'2024-02-28',completed:false}),checkin({performedDate:'2024-03-01'})], '2024-02')]).toEqual(['2024-02-29']);
  });
  it('retention compares prior-month cohort with this month, including January rollover', () => {
    expect(monthlyRetention([checkin({performedDate:'2025-12-01'}), checkin({performedDate:'2026-01-01'}),checkin({studentId:'s2',performedDate:'2025-12-03'})], '2026-01', ['s','s2'])).toEqual({cohort:2,returned:1,percent:50});
    expect(monthlyRetention([], '2026-01', ['s']).percent).toBeNull();
  });
  it('charts maximum executed load per day in chronological order', () => {
    expect(loadProgress([checkin({actualLoadKg:30}),checkin({actualLoadKg:20}),checkin({performedDate:'2026-11-20',actualLoadKg:10}),checkin({actualLoadKg:100,completed:false})], 'e')).toEqual([{date:'2026-11-20',kg:10},{date:'2026-12-01',kg:30}]);
  });
  it('groups daily feedback, persists unread status and reopens on new feedback', () => {
    const list=[checkin({id:'a',studentNote:'Difícil',rpe:8}),checkin({id:'b',studentNote:'Difícil',rpe:6})];
    const entry=groupWorkoutFeedback(list,[])[0];
    expect(entry.notes).toEqual(['Difícil']); expect(entry.effort).toBe(7); expect(entry.unread).toBe(true);
    const review={studentId:'s',performedDate:'2026-12-01',readSignature:entry.signature,reply:'Vamos ajustar',resolved:true,updatedAt:''};
    expect(groupWorkoutFeedback(list,[review])[0]).toMatchObject({unread:false,resolved:true});
    expect(groupWorkoutFeedback([...list,checkin({id:'new'})],[review])[0]).toMatchObject({unread:true,resolved:false});
  });
});
