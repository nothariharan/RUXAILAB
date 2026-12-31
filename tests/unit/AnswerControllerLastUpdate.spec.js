import Controller from '@/app/plugins/firebase/FirebaseFirestoreRepository'
import AnswerController from '@/shared/controllers/AnswerController'
import { STUDY_TYPES } from '@/shared/constants/methodDefinitions'
import UserStudyEvaluatorAnswer from '@/ux/UserTest/models/UserStudyEvaluatorAnswer'

jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('@/app/plugins/firebase/FirebaseFunctionsService', () => ({
  FirebaseFunctionsController: {},
}))
jest.mock('../../src/features/auth/controllers/UserController', () => jest.fn())

const NOW = Date.parse('2026-12-08T16:33:00Z')

describe('AnswerController last update', () => {
  let update

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW)
    update = jest.spyOn(Controller.prototype, 'update').mockResolvedValue()
  })

  afterEach(() => jest.restoreAllMocks())

  const save = {
    saveTestAnswer: (controller, answer) =>
      controller.saveTestAnswer(answer, 'answers-1', STUDY_TYPES.USER),
    updateTaskAnswer: (controller, answer) =>
      controller.updateTaskAnswer(answer, 'answers-1'),
  }

  it.each([
    ['saveTestAnswer', Date.parse('2026-12-02T10:00:00Z')],
    ['saveTestAnswer', null],
    ['updateTaskAnswer', Date.parse('2026-12-02T10:00:00Z')],
    ['updateTaskAnswer', null],
  ])(
    '%s stores the time of this save over a saved value of %s',
    async (method, lastUpdate) => {
      const controller = new AnswerController()
      jest.spyOn(controller, 'getAnswerById').mockResolvedValue({
        taskAnswers: {
          'user-1': new UserStudyEvaluatorAnswer({
            userDocId: 'user-1',
            lastUpdate,
          }).toFirestore(),
        },
      })

      await save[method](
        controller,
        new UserStudyEvaluatorAnswer({ userDocId: 'user-1', lastUpdate }),
      )

      const [, , fields] = update.mock.calls[0]
      expect(fields['taskAnswers.user-1'].lastUpdate).toBe(NOW)
    },
  )
})
