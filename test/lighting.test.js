import test from 'node:test'
import assert from 'node:assert/strict'
import {paintLight,illuminate} from '../src/lighting.js'

const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'}
illuminate(shader,true)
const image=shader.uniforms.lightField.value.image
const unit=224/image.width
const world=(i,j)=>({x:(i+.5)*unit-112,z:(j+.5)*unit-132})
const pixel=(i,j)=>Array.from(image.data.slice(4*(j*image.width+i),4*(j*image.width+i+1)))

test('lantern overlap saturates without altering shop or contact channels',()=>{
  const p=world(125,205)
  paintLight(1,p,3,3,.5)
  paintLight(3,p,1,1,.25)
  for(let i=0;i<2;i++)paintLight(0,p,3,3,.8)
  assert.deepEqual(pixel(125,205),[255,128,0,64])
  assert.ok(pixel(130,205)[0]<pixel(128,205)[0])
  assert.deepEqual(pixel(132,205),[0,0,0,0])
})

test('the illuminated frontage turns with the building',()=>{
  paintLight(2,world(250,230),6,1,1,Math.PI/2)
  assert.equal(pixel(255,230)[2],0)
  assert.ok(pixel(250,235)[2]>0)
  assert.equal(pixel(250,235)[2],pixel(250,225)[2])
})

test('illumination clips at city edges without wrapping into another row',()=>{
  paintLight(1,world(0,9),5,5,1)
  assert.equal(pixel(0,9)[1],255)
  assert.equal(pixel(image.width-1,8)[1],0)
})
