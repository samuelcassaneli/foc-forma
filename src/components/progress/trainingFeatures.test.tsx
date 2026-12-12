import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AttendanceCalendar } from './AttendanceCalendar';
import { FeedbackInbox } from '../trainer/home/FeedbackInbox';
import { TrainerFeedbackReplies } from '../TrainerFeedbackReplies';
import { dataService } from '../../services/dataService';
import { currentMonthIsoLocal } from '../../lib/dates';
import type { Student, WorkoutCheckin } from '../../types/domain';
const user={id:'tr',role:'personal',fullName:'Personal',email:'qa@example.invalid'};
vi.mock('../../context/AuthContext',()=>({useAuth:()=>({user})}));
const checkin={id:'c',studentId:'s',performedDate:currentMonthIsoLocal()+'-01',completed:true,exerciseId:'e',actualLoadKg:20,rpe:8,studentNote:'O ombro incomodou',durationSeconds:1200} as WorkoutCheckin;
beforeEach(()=>{vi.restoreAllMocks();vi.spyOn(dataService,'listFeedbackReviews').mockResolvedValue([]);});
describe('calendar and feedback flows',()=>{
 it('calendar counts once and changes month without inventing attendance',()=>{
  render(<AttendanceCalendar checkins={[checkin,{...checkin,id:'c2'}]} />);
  expect(screen.getByText('1 dia')).toBeInTheDocument();
  expect(screen.getByLabelText('1: treinou')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Mês anterior'}));
  expect(screen.getByText('0 dias')).toBeInTheDocument();
 });
 it('unread badge, reply, resolve and student visibility persist through service',async()=>{
  let stored: Parameters<typeof dataService.saveFeedbackReview>[1] | undefined;
  vi.spyOn(dataService,'saveFeedbackReview').mockImplementation(async(_u,value)=>{stored=value;});
  const {unmount}=render(<MemoryRouter><FeedbackInbox checkins={[checkin]} students={[{id:'s',fullName:'Aluno QA'} as Student]} /></MemoryRouter>);
  await screen.findByText('1 não lidos');
  fireEvent.click(screen.getByRole('button',{name:/Feedbacks dos treinos/}));
  expect(screen.getByText('O ombro incomodou')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Responder'}));
  await waitFor(()=>expect(screen.queryByText('1 não lidos')).not.toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Resposta ao aluno'),{target:{value:'Vamos ajustar o exercício.'}});
  fireEvent.click(screen.getByRole('button',{name:'Responder e resolver'}));
  await waitFor(()=>expect(stored).toMatchObject({reply:'Vamos ajustar o exercício.',resolved:true}));
  fireEvent.click(screen.getByRole('button',{name:'Ver resolvidos'}));
  expect(await screen.findByRole('button',{name:'Reabrir'})).toBeInTheDocument();
  unmount();
  vi.spyOn(dataService,'listFeedbackReviews').mockResolvedValue([{...stored!,updatedAt:new Date().toISOString()}]);
  render(<TrainerFeedbackReplies />);
  expect(await screen.findByText('Vamos ajustar o exercício.')).toBeInTheDocument();
 });
 it('failed save remains unread and explains retry',async()=>{
  vi.spyOn(dataService,'saveFeedbackReview').mockRejectedValue(new Error('Falha ao salvar'));
  render(<MemoryRouter><FeedbackInbox checkins={[checkin]} students={[{id:'s',fullName:'Aluno QA'} as Student]} /></MemoryRouter>);
  await screen.findByText('1 não lidos');fireEvent.click(screen.getByRole('button',{name:/Feedbacks dos treinos/}));
  fireEvent.click(screen.getByRole('button',{name:'Resolver'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao salvar');
  expect(screen.getByText('1 não lidos')).toBeInTheDocument();
 });
});
